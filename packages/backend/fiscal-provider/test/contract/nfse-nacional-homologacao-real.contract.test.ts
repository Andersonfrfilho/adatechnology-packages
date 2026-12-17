import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import https from 'node:https'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import * as forge from 'node-forge'
import { FiscalConnectionError, FiscalValidationError } from '../../src/errors/FiscalError'
import { NfseNacionalProvider, type NfseNacionalTransport } from '../../src/providers/NfseNacionalProvider'
import { buildDps, resolveNfseNacionalLayout } from '../../src/nfse-nacional/NfseNacionalDpsBuilder'
import { buildCancelEvent } from '../../src/nfse-nacional/NfseNacionalEventBuilder'
import { isAmbiguousNfseNacionalFailure } from '../../src/nfse-nacional/NfseNacionalOutcome'
import { loadNfseNacionalCertificate } from '../../src/nfse-nacional/NfseNacionalSigner'
import { parseNfseNacionalXmlForDanfse, renderNfseNacionalDanfse } from '../../src/nfse-nacional/danfse'
import { sefazFetch } from '../../src/sefaz/SefazHttpClient'
import type { NfseNacionalConfig, NfseNacionalData } from '../../src/types'
import { createTestPfx } from '../fixtures/nfse-nacional/certificate.fixture'

// Comportamento medido na produção restrita da Sefin Nacional (dez/2026): versao 1.00/1.01 → E1235,
// 1.02 aceita; 1.02 com IBSCBS sem cNBS → E0322; chave de acesso com letras. Dados aqui são fictícios.
const CNPJ = '11222333000181'
const NOW = new Date('2026-12-16T15:00:00.000Z')
/** Chave de 50 posições com letras no fim, no formato que a produção restrita devolveu. */
const CHAVE_ALFA = '3550308221122233300018100000000000001330000133G10'.padStart(50, '0')
const pfx = createTestPfx({ cnpj: CNPJ, password: 'senha-teste' })

const config: NfseNacionalConfig = {
  model: 'nfse-nacional',
  environment: 'homologacao',
  cnpj: CNPJ,
  ...pfx,
  codigoMunicipioEmissor: '3550308',
  opcaoSimplesNacional: '3',
  regimeApuracaoSimples: '1',
}

const data: NfseNacionalData = {
  numeroDps: 133,
  tomador: { documento: '52998224725', nome: 'Pessoa Exemplo' },
  servico: {
    codigoTributacaoNacional: '090101',
    codigoNbs: '105011900',
    descricao: 'Serviço de exemplo',
    codigoMunicipioPrestacao: '3550308',
    valor: 100,
  },
  // Códigos fictícios: o SDK não tem padrão para IBS/CBS.
  ibscbs: { indicadorFinal: '1', indicadorOperacao: '123456', cst: '410', classificacaoTributaria: '654321' },
}

const semNbs: NfseNacionalData = {
  ...data,
  servico: { ...data.servico, codigoNbs: undefined },
}

const emitParams = (nfseNacionalData: NfseNacionalData, cfg: NfseNacionalConfig = config) => ({
  referenceId: 'r',
  items: [],
  payments: [],
  totalAmount: 0,
  discountAmount: 0,
  config: cfg,
  nfseNacionalData,
})

function recordingTransport(respond: (url: string) => { status: number; body: unknown }) {
  const bodies: Array<Record<string, string> | undefined> = []
  const urls: string[] = []
  const transport: NfseNacionalTransport = async (url, init) => {
    urls.push(url)
    bodies.push(init.body === undefined ? undefined : JSON.parse(init.body))
    const { status, body } = respond(url)
    return new Response(JSON.stringify(body), { status })
  }
  return { bodies, transport, urls }
}

const decode = (b64: string) => gunzipSync(Buffer.from(b64, 'base64')).toString('utf8')

describe('NFS-e Nacional — leiaute 1.02', () => {
  test('homologação usa 1.02 por padrão, com IBSCBS e cNBS', () => {
    const dps = buildDps(config, data, NOW)
    expect(dps.xml.startsWith('<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.02">')).toBe(true)
    expect(dps.xml).toContain('<finNFSe>0</finNFSe>')
    expect(dps.xml).toContain('<cNBS>105011900</cNBS>')
    expect(dps.xml).toContain('<IBSCBS>')
    expect(resolveNfseNacionalLayout(config)).toEqual({ camposReformaTributaria: true, versao: '1.02' })
  })

  test('1.02 com IBS/CBS sem NBS é recusado antes de ir à Sefin (E0322)', async () => {
    let thrown: unknown
    try {
      buildDps(config, semNbs, NOW)
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(FiscalValidationError)
    expect((thrown as FiscalValidationError).message).toContain('servico.codigoNbs')
    expect((thrown as FiscalValidationError).message).toContain('E0322')
    expect((thrown as FiscalValidationError).rawResponse).toEqual({ field: 'servico.codigoNbs' })

    const { urls, transport } = recordingTransport(() => ({ status: 201, body: {} }))
    const result = await new NfseNacionalProvider({ clock: () => NOW, transport }).emit(emitParams(semNbs))
    expect(result).toMatchObject({ success: false, errorCode: 'FISCAL_VALIDATION_ERROR' })
    expect(result.errorMessage).toContain('E0322')
    expect(urls).toHaveLength(0)
  })

  test('1.02 sem o grupo IBSCBS não exige NBS', () => {
    const dps = buildDps(config, { ...semNbs, ibscbs: false }, NOW)
    expect(dps.xml).toContain('versao="1.02"')
    expect(dps.xml).not.toContain('<IBSCBS>')
    expect(dps.xml).not.toContain('cNBS')
  })

  test('layoutVersion explícito: 1.01 e 1.00 continuam disponíveis; 1.00 não aceita campos da reforma', () => {
    const v101 = buildDps({ ...config, layoutVersion: '1.01' }, semNbs, NOW)
    expect(v101.xml).toContain('versao="1.01"')
    expect(v101.xml).toContain('<IBSCBS>')

    const v100 = buildDps({ ...config, layoutVersion: '1.00' }, data, NOW)
    expect(v100.xml).toContain('versao="1.00"')
    expect(v100.xml).not.toContain('finNFSe')
    expect(v100.xml).not.toContain('cNBS')

    expect(() => buildDps({ ...config, layoutVersion: '1.00', camposReformaTributaria: true }, data, NOW)).toThrow(
      'layoutVersion',
    )
  })

  test('produção mantém o comportamento anterior: 1.00 sem reforma, 1.01 com reforma forçada', () => {
    const producao = { ...config, environment: 'producao' } as const
    expect(resolveNfseNacionalLayout(producao)).toEqual({ camposReformaTributaria: false, versao: '1.00' })
    expect(resolveNfseNacionalLayout({ ...producao, camposReformaTributaria: true })).toEqual({
      camposReformaTributaria: true,
      versao: '1.01',
    })
    expect(resolveNfseNacionalLayout({ ...producao, layoutVersion: '1.02' })).toEqual({
      camposReformaTributaria: true,
      versao: '1.02',
    })
    // homologação sem reforma volta ao esquema 1.00, como antes
    expect(resolveNfseNacionalLayout({ ...config, camposReformaTributaria: false })).toEqual({
      camposReformaTributaria: false,
      versao: '1.00',
    })
  })

  test('a versão fica fora do infDPS assinado: a DPS 1.02 enviada vai assinada e com versao="1.02"', async () => {
    const nfseXml = `<NFSe><infNFSe Id="NFS${CHAVE_ALFA}"><nNFSe>133</nNFSe></infNFSe></NFSe>`
    const { bodies, transport } = recordingTransport(() => ({
      status: 201,
      body: { chaveAcesso: CHAVE_ALFA, nfseXmlGZipB64: gzipSync(Buffer.from(nfseXml)).toString('base64') },
    }))
    const result = await new NfseNacionalProvider({ clock: () => NOW, transport }).emit(emitParams(data))
    const sent = decode(bodies[0]!['dpsXmlGZipB64']!)
    expect(sent).toContain('<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.02"><infDPS ')
    expect(sent).toContain('<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">')
    expect(result).toMatchObject({ success: true, chaveAcesso: CHAVE_ALFA, numeroDocumento: 133 })
  })

  test('evento de cancelamento acompanha o 1.02; o resto continua 1.01 como antes', () => {
    const justificativa = 'Emitida por engano no teste'
    const homolog = buildCancelEvent(config, { chaveAcesso: CHAVE_ALFA, motivo: '1', justificativa }, NOW)
    expect(homolog.xml).toContain('<pedRegEvento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.02">')
    const producao = buildCancelEvent(
      { ...config, environment: 'producao' },
      { chaveAcesso: CHAVE_ALFA, motivo: '1', justificativa },
      NOW,
    )
    expect(producao.xml).toContain('versao="1.01"')
  })
})

describe('NFS-e Nacional — chave de acesso alfanumérica', () => {
  test('consulta aceita chave com letras e chave fora do padrão segue invalid_key', async () => {
    const nfseXml =
      '<NFSe><infNFSe><nNFSe>133</nNFSe><dhProc>2026-12-16T12:00:00-03:00</dhProc><cStat>100</cStat>' +
      '<valores><vLiq>100.00</vLiq></valores></infNFSe></NFSe>'
    const { urls, transport } = recordingTransport((url) =>
      url.endsWith(`/nfse/${CHAVE_ALFA}`)
        ? { status: 200, body: { nfseXmlGZipB64: gzipSync(Buffer.from(nfseXml)).toString('base64') } }
        : { status: 404, body: {} },
    )
    const provider = new NfseNacionalProvider({ clock: () => NOW, transport })
    const result = await provider.consult({ config, chaveAcesso: CHAVE_ALFA })
    expect(result).toMatchObject({ chaveAcesso: CHAVE_ALFA, numeroDocumento: '133', status: 'authorized' })
    expect(urls[0]).toBe(`https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse/${CHAVE_ALFA}`)

    for (const bad of [CHAVE_ALFA.toLowerCase(), CHAVE_ALFA.slice(1), `${CHAVE_ALFA.slice(0, 49)}-`]) {
      expect(await provider.consult({ config, chaveAcesso: bad })).toEqual({ status: 'invalid_key' })
    }
    expect(urls).toHaveLength(2)
  })

  test('cancelamento aceita chave com letras no Id e no chNFSe', async () => {
    const { urls, bodies, transport } = recordingTransport(() => ({ status: 200, body: {} }))
    const result = await new NfseNacionalProvider({ clock: () => NOW, transport }).cancel({
      chaveAcesso: CHAVE_ALFA,
      justificativa: 'Emitida por engano no teste',
      codigoCancelamento: '1',
      config,
    })
    expect(result.success).toBe(true)
    expect(urls[0]).toContain(`/nfse/${CHAVE_ALFA}/eventos`)
    const sent = decode(bodies[0]!['pedidoRegistroEventoXmlGZipB64']!)
    expect(sent).toContain(`<infPedReg Id="PRE${CHAVE_ALFA}101101">`)
    expect(sent).toContain(`<chNFSe>${CHAVE_ALFA}</chNFSe>`)
    expect(() =>
      buildCancelEvent(
        config,
        { chaveAcesso: CHAVE_ALFA.toLowerCase(), motivo: '1', justificativa: 'Emitida por engano no teste' },
        NOW,
      ),
    ).toThrow('chaveAcesso')
  })

  test('DANFSe lê e imprime a chave com letras', async () => {
    const fixture = readFileSync(join(__dirname, '../fixtures/nfse-nacional/nfse-autorizada-simples.xml'), 'utf8')
    const xml = fixture.replace(/Id="NFS\d{50}"/u, `Id="NFS${CHAVE_ALFA}"`)
    expect(parseNfseNacionalXmlForDanfse(xml).accessKey).toBe(CHAVE_ALFA)
    const pdf = await renderNfseNacionalDanfse({ xml })
    expect(pdf.bytes.subarray(0, 5).toString()).toBe('%PDF-')
    await expect(
      renderNfseNacionalDanfse({ xml: fixture.replace(/Id="NFS\d{50}"/u, `Id="NFS${CHAVE_ALFA.toLowerCase()}"`) }),
    ).rejects.toThrow('invalid access key')
  })
})

describe('NFS-e Nacional — falha ambígua', () => {
  test('E0014 (DPS já convertida em NFS-e) é ambíguo pelo código, qualquer que seja a mensagem', () => {
    expect(
      isAmbiguousNfseNacionalFailure({
        success: false,
        errorCode: 'E0014',
        errorMessage: '[E0014] DPS já convertida em NFS-e',
        rawResponse: null,
      }),
    ).toBe(true)
  })
})

describe('NFS-e Nacional — TLS do transporte padrão', () => {
  let server: https.Server
  let origin = ''

  beforeAll(async () => {
    // Servidor local com certificado autoassinado: nenhuma chamada sai da máquina.
    const keys = forge.pki.rsa.generateKeyPair(2048)
    const cert = forge.pki.createCertificate()
    cert.publicKey = keys.publicKey
    cert.serialNumber = '02'
    cert.validity.notBefore = new Date(Date.now() - 86_400_000)
    cert.validity.notAfter = new Date(Date.now() + 86_400_000)
    const attrs = [{ name: 'commonName', value: 'localhost' }]
    cert.setSubject(attrs)
    cert.setIssuer(attrs)
    cert.setExtensions([{ name: 'subjectAltName', altNames: [{ type: 7, ip: '127.0.0.1' }] }])
    cert.sign(keys.privateKey, forge.md.sha256.create())
    server = https.createServer(
      { cert: forge.pki.certificateToPem(cert), key: forge.pki.privateKeyToPem(keys.privateKey) },
      (_request, response) => {
        response.writeHead(404, { 'Content-Type': 'application/json' })
        response.end('{}')
      },
    )
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    origin = `https://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(() => {
    server.close()
  })

  test('recusa servidor com certificado que não é de uma AC confiável', async () => {
    const provider = new NfseNacionalProvider({ clock: () => NOW })
    await expect(
      provider.consult({ config: { ...config, baseUrl: `${origin}/SefinNacional` }, chaveAcesso: CHAVE_ALFA }),
    ).rejects.toBeInstanceOf(FiscalConnectionError)
  })

  test('controle: o mesmo servidor responde quando a validação é desligada (caminho SEFAZ, ICP-Brasil)', async () => {
    const certificate = loadNfseNacionalCertificate(pfx.certificadoBase64, pfx.certificadoSenha)
    const response = await sefazFetch(`${origin}/x`, { method: 'GET' }, certificate, 10_000)
    expect(response.status).toBe(404)
  })
})

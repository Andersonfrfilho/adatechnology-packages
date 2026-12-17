import { describe, expect, test } from 'bun:test'
import { gunzipSync, gzipSync } from 'node:zlib'
import { SignedXml } from 'xml-crypto'
import * as forge from 'node-forge'
import { createFiscalProvider } from '../../src/FiscalProviderFactory'
import { NfseNacionalProvider, type NfseNacionalTransport } from '../../src/providers/NfseNacionalProvider'
import {
  deriveNfseNacionalDpsNumber,
  isAmbiguousNfseNacionalFailure,
} from '../../src/nfse-nacional/NfseNacionalOutcome'
import { buildDps } from '../../src/nfse-nacional/NfseNacionalDpsBuilder'
import { buildCancelEvent } from '../../src/nfse-nacional/NfseNacionalEventBuilder'
import type { NfseNacionalConfig, NfseNacionalData } from '../../src/types'
import { createTestPfx } from '../fixtures/nfse-nacional/certificate.fixture'

const CNPJ = '61156864000191'
const CHAVE = '35434022261156864000191000000000000126118345436859'
const NOW = new Date('2026-11-28T16:58:41.000Z')
const pfx = createTestPfx({ cnpj: CNPJ, password: 'senha' })

const config: NfseNacionalConfig = {
  model: 'nfse-nacional',
  environment: 'homologacao',
  cnpj: '61.156.864/0001-91',
  ...pfx,
  codigoMunicipioEmissor: '3543402',
  opcaoSimplesNacional: '3',
  regimeApuracaoSimples: '1',
}

const data: NfseNacionalData = {
  numeroDps: 77,
  tomador: {
    documento: '05.868.574/0010-90',
    nome: 'COMERCIAL ZARAGOZA IMP EXP LTDA',
    endereco: {
      codigoMunicipio: '3554102',
      cep: '12091-000',
      logradouro: 'AVENIDA DOM PEDRO I',
      numero: '6707',
      bairro: 'JARDIM BARONESA',
    },
  },
  servico: {
    codigoTributacaoNacional: '160201',
    codigoNbs: '105011900',
    descricao: 'Transporte de cargas & coletas <21 notas>',
    codigoMunicipioPrestacao: '3543402',
    valor: 1346.93,
  },
  // Sem padrão no SDK: quem emite informa. Aqui, os códigos de um serviço de transporte de carga.
  ibscbs: { indicadorFinal: '0', indicadorOperacao: '070101', cst: '000', classificacaoTributaria: '000001' },
}

type Call = { url: string; method: string; body: Record<string, string> | undefined }

function fakeTransport(respond: (call: Call) => { status: number; body: unknown }) {
  const calls: Call[] = []
  const transport: NfseNacionalTransport = async (url, init) => {
    const call: Call = { url, method: init.method, body: init.body === undefined ? undefined : JSON.parse(init.body) }
    calls.push(call)
    const { status, body } = respond(call)
    return new Response(JSON.stringify(body), { status })
  }
  return { calls, transport }
}

function decodeXml(b64: string): string {
  return gunzipSync(Buffer.from(b64, 'base64')).toString('utf8')
}

function signatureIsValid(xml: string): boolean {
  const signature = /<Signature xmlns="http:\/\/www\.w3\.org\/2000\/09\/xmldsig#">[\s\S]*<\/Signature>/.exec(xml)![0]
  const certPem = forge.pki.certificateToPem(
    forge.pki.certificateFromAsn1(
      forge.asn1.fromDer(forge.util.decode64(/<X509Certificate>([^<]+)<\/X509Certificate>/.exec(xml)![1]!)),
    ),
  )
  const verifier = new SignedXml({ publicCert: certPem })
  verifier.loadSignature(signature)
  return verifier.checkSignature(xml)
}

describe('NFS-e Nacional — DPS', () => {
  test('Id tem 45 caracteres e a ordem do leiaute 1.01/1.02 (finNFSe depois de tpEmit, indDest antes de serv, cNBS antes de xDescServ)', () => {
    const dps = buildDps(config, data, NOW)
    expect(dps.id).toBe('DPS354340226115686400019100001000000000000077')
    expect(dps.id).toHaveLength(45)
    const order = [
      '<tpAmb>2</tpAmb>',
      '<tpEmit>1</tpEmit><finNFSe>0</finNFSe><cLocEmi>3543402</cLocEmi>',
      '<prest>',
      '<toma>',
      '<indDest>0</indDest><serv>',
      '<cTribNac>160201</cTribNac><cNBS>105011900</cNBS><xDescServ>',
      '<IBSCBS>',
    ]
    let cursor = -1
    for (const piece of order) {
      const index = dps.xml.indexOf(piece)
      expect(index).toBeGreaterThan(cursor)
      cursor = index
    }
    expect(dps.xml).toContain('<dhEmi>2026-11-28T13:58:41-03:00</dhEmi>')
    expect(dps.xml).toContain('<dCompet>2026-11-28</dCompet>')
    expect(dps.xml).toContain('<vServ>1346.93</vServ>')
    expect(dps.xml).toContain('<CST>000</CST><cClassTrib>000001</cClassTrib></trib>')
    expect(dps.xml).not.toContain('gIBSCBS')
  })

  test('produção real não leva os campos da reforma (finNFSe, indDest, IBSCBS), que o esquema atual recusa com E1235', () => {
    const producao = buildDps({ ...config, environment: 'producao' }, data, NOW)
    expect(producao.xml).toContain('<tpAmb>1</tpAmb>')
    expect(producao.xml).toContain('<tpEmit>1</tpEmit><cLocEmi>3543402</cLocEmi>')
    expect(producao.xml).not.toContain('finNFSe')
    expect(producao.xml).not.toContain('indDest')
    expect(producao.xml).not.toContain('IBSCBS')
    expect(producao.xml).toContain('<cTribNac>160201</cTribNac>')
    // DPS_v1.00.xsd (o que a produção real valida): versao 1.00 e sem cNBS
    expect(producao.xml).toContain('<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.00">')
    expect(producao.xml).not.toContain('cNBS')

    const forcado = buildDps({ ...config, environment: 'producao', camposReformaTributaria: true }, data, NOW)
    expect(forcado.xml).toContain('<finNFSe>0</finNFSe>')
    expect(forcado.xml).toContain('<IBSCBS>')
    expect(forcado.xml).toContain('versao="1.01"')
    expect(forcado.xml).toContain('<cNBS>105011900</cNBS>')

    const restrita = buildDps({ ...config, camposReformaTributaria: false }, data, NOW)
    expect(restrita.xml).not.toContain('finNFSe')
  })

  test('escapa texto livre e omite IBS/CBS quando pedido', () => {
    const dps = buildDps(config, { ...data, ibscbs: false }, NOW)
    expect(dps.xml).toContain('Transporte de cargas &amp; coletas &lt;21 notas&gt;')
    expect(dps.xml).not.toContain('<IBSCBS>')
  })

  test('recusa entrada inválida com erro nomeado, sem montar XML', () => {
    expect(() => buildDps(config, { ...data, numeroDps: '1234567890123456' }, NOW)).toThrow('numeroDps')
    expect(() => buildDps(config, { ...data, tomador: { ...data.tomador, documento: '123' } }, NOW)).toThrow(
      'tomador.documento',
    )
    expect(() => buildDps({ ...config, versaoAplicativo: 'x'.repeat(21) }, data, NOW)).toThrow('versaoAplicativo')
    expect(() => buildDps({ ...config, codigoMunicipioEmissor: '35434' }, data, NOW)).toThrow('codigoMunicipioEmissor')
  })
})

describe('NFS-e Nacional — emissão', () => {
  test('assina a DPS, envia gzip+base64 por POST /nfse e devolve a nota autorizada', async () => {
    const nfseXml = '<NFSe><infNFSe><nNFSe>126</nNFSe></infNFSe></NFSe>'
    const { calls, transport } = fakeTransport(() => ({
      status: 201,
      body: {
        chaveAcesso: CHAVE,
        idDps: `NFS${CHAVE}`,
        nfseXmlGZipB64: gzipSync(Buffer.from(nfseXml)).toString('base64'),
        alertas: [],
      },
    }))
    const provider = new NfseNacionalProvider({ clock: () => NOW, transport })
    const result = await provider.emit({
      referenceId: 'r1',
      items: [],
      payments: [],
      totalAmount: 0,
      discountAmount: 0,
      config,
      nfseNacionalData: data,
    })

    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe('https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse')
    const sent = decodeXml(calls[0]!.body!['dpsXmlGZipB64']!)
    expect(sent.startsWith('<?xml version="1.0" encoding="UTF-8"?><DPS ')).toBe(true)
    expect(sent).toContain('<Signature xmlns="http://www.w3.org/2000/09/xmldsig#">')
    expect(sent).toContain('rsa-sha256')
    expect(signatureIsValid(sent)).toBe(true)

    expect(result.success).toBe(true)
    expect(result.chaveAcesso).toBe(CHAVE)
    expect(result.numeroDocumento).toBe(126)
    expect(result.serie).toBe('1')
    expect(result.xmlAutorizado).toBe(nfseXml)
  })

  test('produção usa a origem de produção', async () => {
    const { calls, transport } = fakeTransport(() => ({
      status: 400,
      body: { erros: [{ Codigo: 'E0001', Descricao: 'x' }] },
    }))
    await new NfseNacionalProvider({ clock: () => NOW, transport }).emit({
      referenceId: 'r',
      items: [],
      payments: [],
      totalAmount: 0,
      discountAmount: 0,
      config: { ...config, environment: 'producao' },
      nfseNacionalData: data,
    })
    expect(calls[0]!.url).toBe('https://sefin.nfse.gov.br/SefinNacional/nfse')
  })

  test('recusa da API volta como falha com código e mensagem, sem lançar', async () => {
    const { transport } = fakeTransport(() => ({
      status: 400,
      body: { erros: [{ Codigo: 'E1235', Descricao: 'Falha no esquema XML do DF-e.', Complemento: 'campo x' }] },
    }))
    const result = await new NfseNacionalProvider({ clock: () => NOW, transport }).emit({
      referenceId: 'r',
      items: [],
      payments: [],
      totalAmount: 0,
      discountAmount: 0,
      config,
      nfseNacionalData: data,
    })
    expect(result.success).toBe(false)
    expect(result.errorCode).toBe('E1235')
    expect(result.errorMessage).toContain('Falha no esquema XML do DF-e. campo x')
  })

  test('sem nfseNacionalData ou com dado inválido não chama a API', async () => {
    const { calls, transport } = fakeTransport(() => ({ status: 201, body: {} }))
    const provider = new NfseNacionalProvider({ clock: () => NOW, transport })
    const base = { referenceId: 'r', items: [], payments: [], totalAmount: 0, discountAmount: 0, config }
    expect((await provider.emit(base)).errorCode).toBe('MISSING_NFSE_NACIONAL_DATA')
    const invalid = await provider.emit({ ...base, nfseNacionalData: { ...data, numeroDps: 'abc' } })
    expect(invalid.success).toBe(false)
    expect(invalid.errorCode).toBe('FISCAL_VALIDATION_ERROR')
    expect(calls).toHaveLength(0)
  })

  test('a fábrica entrega o provedor pelo model', () => {
    expect(createFiscalProvider(config)).toBeInstanceOf(NfseNacionalProvider)
  })
})

describe('NFS-e Nacional — cancelamento', () => {
  test('evento e101101 assinado em POST /nfse/{chave}/eventos', async () => {
    const { calls, transport } = fakeTransport(() => ({
      status: 200,
      body: { eventoXmlGZipB64: gzipSync(Buffer.from('<evento/>')).toString('base64') },
    }))
    const result = await new NfseNacionalProvider({ clock: () => NOW, transport }).cancel({
      chaveAcesso: CHAVE,
      justificativa: 'Emitida em duplicidade por engano',
      codigoCancelamento: '1',
      config,
    })
    expect(calls[0]!.url).toBe(`https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse/${CHAVE}/eventos`)
    const sent = decodeXml(calls[0]!.body!['pedidoRegistroEventoXmlGZipB64']!)
    expect(sent).toContain(`<infPedReg Id="PRE${CHAVE}101101">`)
    expect(sent).toContain('<xDesc>Cancelamento de NFS-e</xDesc><cMotivo>1</cMotivo>')
    expect(sent).toContain(`<CNPJAutor>${CNPJ}</CNPJAutor>`)
    expect(signatureIsValid(sent)).toBe(true)
    expect(result.success).toBe(true)
    expect(result.xmlEvento).toBe('<evento/>')
  })

  test('código 4 e ausente viram "outros" (9); justificativa curta é recusada', () => {
    const event = buildCancelEvent(
      config,
      { chaveAcesso: CHAVE, motivo: '9', justificativa: 'Motivo com mais de quinze letras' },
      NOW,
    )
    expect(event.xml).toContain('<cMotivo>9</cMotivo>')
    expect(() => buildCancelEvent(config, { chaveAcesso: CHAVE, motivo: '1', justificativa: 'curta' }, NOW)).toThrow(
      'justificativa',
    )
    expect(() =>
      buildCancelEvent(
        config,
        { chaveAcesso: '123', motivo: '1', justificativa: 'Motivo com mais de quinze letras' },
        NOW,
      ),
    ).toThrow('chaveAcesso')
  })

  test('falha da API volta como falha com o código', async () => {
    const { transport } = fakeTransport(() => ({
      status: 400,
      body: { erro: { Codigo: 'E0840', Descricao: 'NFS-e já cancelada' } },
    }))
    const result = await new NfseNacionalProvider({ clock: () => NOW, transport }).cancel({
      chaveAcesso: CHAVE,
      justificativa: 'Emitida em duplicidade por engano',
      config,
    })
    expect(result).toMatchObject({ success: false, errorCode: 'E0840' })
  })
})

describe('NFS-e Nacional — testConnection', () => {
  // The test certificate is generated now (valid from yesterday), so validity is checked against the real clock.
  const CERTIFICATE_NOW = new Date()

  test('reprova certificado vencido e CNPJ divergente sem tocar a rede', async () => {
    const { calls, transport } = fakeTransport(() => ({ status: 404, body: {} }))
    const provider = new NfseNacionalProvider({
      clock: () => new Date(CERTIFICATE_NOW.getTime() + 90 * 86_400_000),
      transport,
    })
    expect((await provider.testConnection({ config })).message).toContain('fora da validade')
    const other = new NfseNacionalProvider({ clock: () => CERTIFICATE_NOW, transport })
    expect((await other.testConnection({ config: { ...config, cnpj: '11222333000181' } })).message).toContain('CNPJ')
    expect(calls).toHaveLength(0)
  })

  test('404 numa DPS inexistente prova que a API respondeu; 403 reprova', async () => {
    const ok = fakeTransport(() => ({ status: 404, body: {} }))
    expect(
      (
        await new NfseNacionalProvider({ clock: () => CERTIFICATE_NOW, transport: ok.transport }).testConnection({
          config,
        })
      ).ok,
    ).toBe(true)
    const denied = fakeTransport(() => ({ status: 403, body: {} }))
    expect(
      (
        await new NfseNacionalProvider({ clock: () => CERTIFICATE_NOW, transport: denied.transport }).testConnection({
          config,
        })
      ).ok,
    ).toBe(false)
  })
})

describe('NFS-e Nacional — consulta', () => {
  const nfseXml =
    '<NFSe><infNFSe><nNFSe>126</nNFSe><dhProc>2026-11-28T13:59:00-03:00</dhProc><cStat>100</cStat>' +
    '<valores><vLiq>1346.93</vLiq></valores><DPS><infDPS><valores><vServPrest><vServ>1346.93</vServ></vServPrest></valores></infDPS></DPS></infNFSe></NFSe>'
  const nfseBody = {
    chaveAcesso: CHAVE,
    nfseXmlGZipB64: gzipSync(Buffer.from(nfseXml)).toString('base64'),
  }

  test('nota autorizada: lê número, instante e valor do XML, sem pedir evento de cancelamento válido', async () => {
    const { calls, transport } = fakeTransport((call) =>
      call.url.endsWith(`/nfse/${CHAVE}`)
        ? { status: 200, body: nfseBody }
        : { status: 404, body: { erros: [{ Codigo: 'E404', Descricao: 'sem evento' }] } },
    )
    const provider = new NfseNacionalProvider({ clock: () => NOW, transport })
    const result = await provider.consult({ chaveAcesso: CHAVE, config })
    expect(result).toEqual({
      chaveAcesso: CHAVE,
      numeroDocumento: '126',
      autorizadaEm: '2026-11-28T16:59:00.000Z',
      status: 'authorized',
      valorServico: '1346.93',
      xmlAutorizado: nfseXml,
    })
    expect(calls.map((call) => call.method)).toEqual(['GET', 'GET'])
    expect(calls[1]!.url).toContain(`/nfse/${CHAVE}/eventos/101101/1`)
  })

  test('nota com evento de cancelamento vence a autorizada', async () => {
    const { transport } = fakeTransport((call) =>
      call.url.endsWith(`/nfse/${CHAVE}`)
        ? { status: 200, body: nfseBody }
        : { status: 200, body: { eventos: [{ tipoEvento: '101101' }] } },
    )
    const provider = new NfseNacionalProvider({ clock: () => NOW, transport })
    const result = await provider.consult({ chaveAcesso: CHAVE, config })
    expect(result.status).toBe('cancelled')
  })

  test('404 na nota é not_found; outro status é erro ambíguo; chave malformada nem chama a rede', async () => {
    const missing = fakeTransport(() => ({ status: 404, body: {} }))
    expect(
      (await new NfseNacionalProvider({ transport: missing.transport }).consult({ chaveAcesso: CHAVE, config })).status,
    ).toBe('not_found')

    const broken = fakeTransport(() => ({ status: 503, body: {} }))
    expect(
      await new NfseNacionalProvider({ transport: broken.transport }).consult({ chaveAcesso: CHAVE, config }),
    ).toEqual({ httpStatus: 503, status: 'error' })

    const never = fakeTransport(() => ({ status: 200, body: {} }))
    expect(
      await new NfseNacionalProvider({ transport: never.transport }).consult({ chaveAcesso: '123', config }),
    ).toEqual({ status: 'invalid_key' })
    expect(never.calls).toHaveLength(0)
  })

  test('XML sem cStat 100, número ou instante é malformed, nunca autorizada', async () => {
    const bad = gzipSync(Buffer.from('<NFSe><infNFSe><cStat>100</cStat></infNFSe></NFSe>')).toString('base64')
    const { transport } = fakeTransport((call) =>
      call.url.endsWith(`/nfse/${CHAVE}`) ? { status: 200, body: { nfseXmlGZipB64: bad } } : { status: 404, body: {} },
    )
    const result = await new NfseNacionalProvider({ transport }).consult({ chaveAcesso: CHAVE, config })
    expect(result.status).toBe('malformed')
  })
})

describe('NFS-e Nacional — número da DPS e classificação de falha', () => {
  test('a mesma semente dá o mesmo número de 1 a 15 dígitos, e sementes distintas divergem', () => {
    const a = deriveNfseNacionalDpsNumber('request-key-1')
    expect(deriveNfseNacionalDpsNumber('request-key-1')).toBe(a)
    expect(deriveNfseNacionalDpsNumber('request-key-2')).not.toBe(a)
    expect(a).toMatch(/^[1-9]\d{0,14}$/)
  })

  test('HTTP 5xx, sem código e duplicidade são ambíguos; o resto é recusa', () => {
    const failure = (errorCode: string | undefined, errorMessage = '') =>
      ({ success: false, errorCode, errorMessage, rawResponse: null }) as const
    expect(isAmbiguousNfseNacionalFailure(failure('HTTP_502'))).toBe(true)
    expect(isAmbiguousNfseNacionalFailure(failure(undefined))).toBe(true)
    expect(isAmbiguousNfseNacionalFailure(failure('E0014', 'DPS em duplicidade'))).toBe(true)
    expect(isAmbiguousNfseNacionalFailure(failure('E0001', 'CNPJ inválido'))).toBe(false)
  })
})

/**
 * Exemplo executável da NFS-e Nacional — 100% offline.
 *
 *   bun docs/nfse-nacional-exemplo.ts
 *
 * Usa um certificado A1 AUTOASSINADO gerado na hora e um transporte falso: nada sai do processo, nenhum certificado
 * real é lido e o Sistema Nacional não é contatado. Em produção, troque só `config` (certificado real vindo de cofre) e
 * remova a opção `transport`. CNPJ e CPF abaixo são fictícios, com dígito verificador válido.
 */
import { gunzipSync, gzipSync } from 'node:zlib'

import * as forge from 'node-forge'

import {
  NfseNacionalProvider,
  deriveNfseNacionalDpsNumber,
  isAmbiguousNfseNacionalFailure,
  renderNfseNacionalDanfse,
  type NfseNacionalConfig,
  type NfseNacionalData,
  type NfseNacionalTransport,
} from '../src'

const CNPJ_PRESTADOR = '11222333000181'

function createSelfSignedPfx(cnpj: string, password: string): { certificadoBase64: string; certificadoSenha: string } {
  const keys = forge.pki.rsa.generateKeyPair(2048)
  const cert = forge.pki.createCertificate()
  cert.publicKey = keys.publicKey
  cert.serialNumber = '01'
  cert.validity.notBefore = new Date(Date.now() - 86_400_000)
  cert.validity.notAfter = new Date(Date.now() + 30 * 86_400_000)
  const subject = [{ name: 'commonName', value: `PRESTADOR EXEMPLO LTDA:${cnpj}` }]
  cert.setSubject(subject)
  cert.setIssuer(subject)
  cert.sign(keys.privateKey, forge.md.sha256.create())
  const p12 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], password)
  return { certificadoBase64: forge.util.encode64(forge.asn1.toDer(p12).getBytes()), certificadoSenha: password }
}

const config: NfseNacionalConfig = {
  model: 'nfse-nacional',
  environment: 'homologacao', // tpAmb 2: produção restrita do Sistema Nacional, sem valor fiscal
  cnpj: CNPJ_PRESTADOR,
  ...createSelfSignedPfx(CNPJ_PRESTADOR, 'senha-de-exemplo'),
  codigoMunicipioEmissor: '3550308',
  opcaoSimplesNacional: '3', // optante ME/EPP
  regimeApuracaoSimples: '1',
}

// Idempotência: a MESMA semente (ex.: o id do pedido) dá sempre o MESMO número de DPS.
const numeroDps = deriveNfseNacionalDpsNumber('pedido-0001')

const data: NfseNacionalData = {
  numeroDps,
  tomador: { documento: '529.982.247-25', nome: 'Fulano de Tal' }, // CPF ou CNPJ é obrigatório
  servico: {
    codigoTributacaoNacional: '090101', // cTribNac de 6 dígitos (exemplo de hospedagem; confirme com o contador)
    // 9 dígitos, obrigatório no 1.02 com IBS/CBS (E0322). 101010100 não existe (E0316); 105011900 existe e foi aceito
    // na produção restrita, mas o NBS da SUA atividade é decisão do contador.
    codigoNbs: '105011900',
    descricao: 'Hospedagem — 2 diárias',
    codigoMunicipioPrestacao: '3550308',
    valor: 640,
  },
  // IBS/CBS não tem padrão no SDK (desde a 0.11): com a reforma ligada (homologação) os quatro códigos são
  // obrigatórios. Os valores abaixo são FICTÍCIOS, só para o exemplo rodar: os da sua operação vêm do contador.
  // Sem o grupo: `ibscbs: false`.
  ibscbs: { indicadorFinal: '1', indicadorOperacao: '123456', cst: '410', classificacaoTributaria: '654321' },
}

// --- Transporte falso: faz o papel do Sistema Nacional -------------------------------------------------------------
// A produção restrita devolve chave com letras (50 posições [0-9A-Z]): o SDK aceita.
const CHAVE = '35503082211222333000181000000000000126118345436G10'
const autorizada =
  `<NFSe><infNFSe Id="NFS${CHAVE}"><nNFSe>126</nNFSe><dhProc>2026-12-10T12:00:00-03:00</dhProc><cStat>100</cStat>` +
  `<valores><vLiq>640.00</vLiq></valores></infNFSe></NFSe>`
let cancelada = false

const transport: NfseNacionalTransport = async (url, init) => {
  if (init.method === 'POST' && url.endsWith('/nfse')) {
    const sent = gunzipSync(Buffer.from(JSON.parse(init.body ?? '{}').dpsXmlGZipB64, 'base64')).toString('utf8')
    console.log(
      'POST /nfse  → DPS assinada?',
      sent.includes('<Signature'),
      '| versao',
      /versao="([\d.]+)"/.exec(sent)?.[1],
    )
    return new Response(
      JSON.stringify({ chaveAcesso: CHAVE, nfseXmlGZipB64: gzipSync(Buffer.from(autorizada)).toString('base64') }),
      { status: 201 },
    )
  }
  if (init.method === 'POST' && url.endsWith('/eventos')) {
    cancelada = true
    return new Response(JSON.stringify({ eventoXmlGZipB64: gzipSync(Buffer.from('<evento/>')).toString('base64') }))
  }
  if (url.includes('/eventos/101101/1')) {
    return new Response(JSON.stringify(cancelada ? { eventos: [{ tipoEvento: '101101' }] } : {}), {
      status: cancelada ? 200 : 404,
    })
  }
  return new Response(
    JSON.stringify({ chaveAcesso: CHAVE, nfseXmlGZipB64: gzipSync(Buffer.from(autorizada)).toString('base64') }),
  )
}

const provider = new NfseNacionalProvider({ transport })

// 1. Emitir
const emitted = await provider.emit({
  referenceId: 'pedido-0001',
  items: [],
  payments: [],
  totalAmount: 0,
  discountAmount: 0,
  config,
  nfseNacionalData: data,
})
console.log('emit        →', {
  success: emitted.success,
  chaveAcesso: emitted.chaveAcesso,
  numero: emitted.numeroDocumento,
})
if (!emitted.success || emitted.chaveAcesso === undefined || emitted.xmlAutorizado === undefined) {
  // Falha ambígua: a nota pode ter nascido. Reenvie a MESMA DPS ou consulte; nunca gere outro número.
  console.log('ambígua?', isAmbiguousNfseNacionalFailure(emitted), emitted.errorCode)
  process.exit(1)
}

// 2. DANFSe (PDF a partir do XML autorizado; em homologação leva a legenda "SEM VALOR FISCAL")
const danfse = await renderNfseNacionalDanfse({ xml: emitted.xmlAutorizado })
console.log('DANFSe      →', danfse.bytes.subarray(0, 5).toString(), `${danfse.pageCount} página(s)`)

// 3. Consultar
console.log('consult     →', (await provider.consult({ config, chaveAcesso: emitted.chaveAcesso })).status)

// 4. Cancelar (justificativa de 15 a 255 caracteres; motivo '1' = erro na emissão)
const canceled = await provider.cancel({
  chaveAcesso: emitted.chaveAcesso,
  justificativa: 'Emitida por engano no teste de exemplo',
  codigoCancelamento: '1',
  config,
})
console.log('cancel      →', canceled.success)
console.log('consult     →', (await provider.consult({ config, chaveAcesso: emitted.chaveAcesso })).status)

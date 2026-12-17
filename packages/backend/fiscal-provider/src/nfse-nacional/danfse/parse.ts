import { XMLParser, XMLValidator } from 'fast-xml-parser'

import { NFSE_NACIONAL_ACCESS_KEY_PATTERN } from '../NfseNacionalConstants'
import { type DanfseDocument, NfseDanfseXmlInvalidError } from './types'

const ID_PREFIX = 'NFS'

/** `parseTagValue: false` é obrigatório: `1524.07` convertido para float binário perde centavo. */
const xmlParser = new XMLParser({
  attributeNamePrefix: '@',
  ignoreAttributes: false,
  parseAttributeValue: false,
  parseTagValue: false,
  removeNSPrefix: true,
  trimValues: true,
})

type XmlNode = Record<string, unknown>

/**
 * O DANFSe nasce do **XML autorizado** que o Sistema Nacional devolveu, nunca do payload enviado.
 * Cada campo é procurado pelo nome dentro do bloco certo (NFS-e ou DPS aninhado).
 */
export function parseNfseNacionalXmlForDanfse(xml: string): DanfseDocument {
  if (XMLValidator.validate(xml) !== true) throw new NfseDanfseXmlInvalidError('malformed XML')
  const root = asNode(xmlParser.parse(xml))
  const info = asNode(asNode(root?.['NFSe'])?.['infNFSe'])
  if (info === undefined) throw new NfseDanfseXmlInvalidError('missing infNFSe')

  const id = text(info['@Id'])
  const accessKey = id.startsWith(ID_PREFIX) ? id.slice(ID_PREFIX.length) : id
  if (!NFSE_NACIONAL_ACCESS_KEY_PATTERN.test(accessKey)) throw new NfseDanfseXmlInvalidError('invalid access key')

  const emit = asNode(info['emit']) ?? {}
  const address = asNode(emit['enderNac']) ?? {}
  const values = asNode(info['valores']) ?? {}
  const dps = asNode(asNode(info['DPS'])?.['infDPS']) ?? {}
  const taker = asNode(dps['toma']) ?? {}
  const cServ = asNode(asNode(dps['serv'])?.['cServ']) ?? {}
  const dpsValues = asNode(dps['valores']) ?? {}
  const tribMun = asNode(asNode(dpsValues['trib'])?.['tribMun']) ?? {}
  const regime = asNode(asNode(dps['prest'])?.['regTrib']) ?? {}
  const totTrib = asNode(asNode(dpsValues['trib'])?.['totTrib']) ?? {}
  const ibsGroup = asNode(info['IBSCBS'])
  const ibsValues = asNode(ibsGroup?.['valores']) ?? {}
  const ibsState = asNode(ibsValues['uf']) ?? {}
  const ibsMunicipal = asNode(ibsValues['mun']) ?? {}
  const cbsRates = asNode(ibsValues['fed']) ?? {}
  const ibsTotals = asNode(ibsGroup?.['totCIBS']) ?? {}
  const ibsTotalGroup = asNode(ibsTotals['gIBS']) ?? {}
  const dpsIbs = asNode(dps['IBSCBS']) ?? {}
  const dpsIbsTrib = asNode(asNode(dpsIbs['valores'])?.['trib']) ?? {}
  // `ambGer` NÃO é o ambiente: é o sistema gerador (1 prefeitura, 2 Sefin Nacional). O ambiente é o `tpAmb` do DPS.
  const restricted = text(dps['tpAmb']) === '2'
  const specialRegime = text(regime['regEspTrib'])

  return {
    accessKey,
    amounts: {
      approximateTaxRate: text(totTrib['pTotTribSN']),
      calculationBase: text(values['vBC']),
      issqn: text(values['vISSQN']),
      issqnRate: text(values['pAliqAplic']) || text(tribMun['pAliq']),
      net: text(values['vLiq']),
      service: text(asNode(dpsValues['vServPrest'])?.['vServ']),
    },
    competence: text(dps['dCompet']),
    dps: { issuedAt: text(dps['dhEmi']), number: text(dps['nDPS']), series: text(dps['serie']) },
    emitter: {
      address: formatAddress(address),
      contact: [text(emit['email']), formatPhone(text(emit['fone']))].filter((p) => p !== '').join(' · '),
      municipalRegistration: text(emit['IM']),
      name: text(emit['xNome']),
      regime: describeSimplesRegime(text(regime['opSimpNac']), text(regime['regApTribSN'])),
      taxId: text(emit['CNPJ']) || text(emit['CPF']),
    },
    environment: restricted ? 'homologation' : 'production',
    ...(ibsGroup === undefined
      ? {}
      : {
          ibscbs: {
            calculationBase: text(ibsValues['vBC']),
            cbs: {
              amount: text(asNode(ibsTotals['gCBS'])?.['vCBS']),
              effectiveRate: text(cbsRates['pAliqEfetCBS']),
              rate: text(cbsRates['pCBS']),
            },
            classification: text(dpsIbsTrib['cClassTrib']),
            cst: text(dpsIbsTrib['CST']),
            ibsMunicipal: {
              amount: text(asNode(ibsTotalGroup['gIBSMunTot'])?.['vIBSMun']),
              effectiveRate: text(ibsMunicipal['pAliqEfetMun']),
              rate: text(ibsMunicipal['pIBSMun']),
            },
            ibsState: {
              amount: text(asNode(ibsTotalGroup['gIBSUFTot'])?.['vIBSUF']),
              effectiveRate: text(ibsState['pAliqEfetUF']),
              rate: text(ibsState['pIBSUF']),
            },
            operationIndicator: text(dpsIbs['cIndOp']),
          },
        }),
    issuedAt: text(info['dhProc']) || text(dps['dhEmi']),
    municipality: text(info['xLocEmi']),
    nationalNumber: text(info['nDFSe']),
    number: text(info['nNFSe']),
    service: {
      description: text(cServ['xDescServ']),
      incidenceMunicipality: text(info['xLocIncid']),
      municipality: text(info['xLocPrestacao']) || text(info['xLocEmi']),
      nationalTaxationCode: text(cServ['cTribNac']),
      nationalTaxationName: text(info['xTribNac']),
      nbs: [text(cServ['cNBS']), text(info['xNBS'])].filter((p) => p !== '').join(' - '),
      specialRegime: specialRegime === '0' || specialRegime === '' ? 'Nenhum' : specialRegime,
      taxationType: text(tribMun['tribISSQN']) === '1' ? 'Operação tributável' : text(tribMun['tribISSQN']),
      withheld: text(tribMun['tpRetISSQN']) === '2',
    },
    simplesNational: ['2', '3'].includes(text(regime['opSimpNac'])),
    taker: {
      address: parseTakerAddress(asNode(taker['end']) ?? {}),
      name: text(taker['xNome']),
      taxId: text(taker['CNPJ']) || text(taker['CPF']),
    },
  }
}

const SIMPLES_OPTION: Readonly<Record<string, string>> = {
  '1': 'Não optante',
  '2': 'Optante - Microempreendedor Individual (MEI)',
  '3': 'Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)',
}
const SIMPLES_APPORTIONMENT: Readonly<Record<string, string>> = {
  '1': 'Regime de apuração dos tributos federais e municipal pelo SN',
  '2': 'Regime de apuração dos tributos federais pelo SN e ISSQN fora do SN',
  '3': 'Regime de apuração dos tributos federais e municipal fora do SN',
}

function describeSimplesRegime(option: string, apportionment: string): string {
  return [SIMPLES_OPTION[option] ?? '', SIMPLES_APPORTIONMENT[apportionment] ?? ''].filter((p) => p !== '').join(' | ')
}

function formatPhone(digits: string): string {
  const only = digits.replace(/\D/gu, '')
  if (only.length === 11) return `(${only.slice(0, 2)}) ${only.slice(2, 7)}-${only.slice(7)}`
  if (only.length === 10) return `(${only.slice(0, 2)}) ${only.slice(2, 6)}-${only.slice(6)}`
  return only
}

function parseTakerAddress(end: XmlNode): { cityIbgeCode: string; line: string; postalCode: string } {
  const national = asNode(end['endNac']) ?? {}
  const street = [text(end['xLgr']), text(end['nro'])].filter((p) => p !== '').join(', ')
  const line = [street, text(end['xCpl']), text(end['xBairro'])].filter((p) => p !== '').join(' - ')
  const postalDigits = text(national['CEP']).replace(/\D/gu, '')
  const postalCode = postalDigits.length === 8 ? `${postalDigits.slice(0, 5)}-${postalDigits.slice(5)}` : postalDigits
  return { cityIbgeCode: text(national['cMun']), line, postalCode }
}

function formatAddress(address: XmlNode): string {
  const street = [text(address['xLgr']), text(address['nro'])].filter((p) => p !== '')
  const place = [text(address['xBairro']), text(address['UF'])].filter((p) => p !== '')
  return [street.join(', '), place.join(' - '), text(address['CEP'])].filter((p) => p !== '').join(' - ')
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function asNode(value: unknown): XmlNode | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as XmlNode) : undefined
}

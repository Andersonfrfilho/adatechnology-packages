/** Namespace e versão do leiaute da DPS/NFS-e do Sistema Nacional (DPS_v1.01.xsd). */
export const NFSE_NACIONAL_NAMESPACE = 'http://www.sped.fazenda.gov.br/nfse'
export const NFSE_NACIONAL_LAYOUT_VERSION = '1.01'
/** Esquema que a produção real ainda valida (DPS_v1.00.xsd): sem `finNFSe`, `indDest`, `IBSCBS` nem `cNBS`. */
export const NFSE_NACIONAL_LAYOUT_VERSION_PRODUCAO = '1.00'
/**
 * Leiaute que a produção restrita exige (medido em dez/2026: 1.00 e 1.01 dão `E1235`, 1.02 é aceito).
 * Com o grupo `IBSCBS`, o `cNBS` passa a ser obrigatório (`E0322`).
 */
export const NFSE_NACIONAL_LAYOUT_VERSION_HOMOLOGACAO = '1.02'

/** Chave de acesso da NFS-e: 50 posições, dígitos ou letras maiúsculas (a produção restrita devolve letras). */
export const NFSE_NACIONAL_ACCESS_KEY_PATTERN = /^[0-9A-Z]{50}$/u

/** Código da Sefin para DPS já convertida em NFS-e: a nota existe, consulte e adote; não renumere. */
export const NFSE_NACIONAL_DPS_ALREADY_ISSUED_CODE = 'E0014'

/** Origem da API Sefin Nacional por ambiente (POST /nfse e eventos). */
export const NFSE_NACIONAL_BASE_URL = {
  homologacao: 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional',
  producao: 'https://sefin.nfse.gov.br/SefinNacional',
} as const

/** `tpAmb` do leiaute: 1 produção, 2 homologação (produção restrita). */
export const NFSE_NACIONAL_TP_AMB = { homologacao: '2', producao: '1' } as const

export const NFSE_NACIONAL_DEFAULT_TIMEOUT_MS = 30_000
export const NFSE_NACIONAL_DEFAULT_VER_APLIC = 'ada-fiscal-provider'

/** Código do evento de cancelamento de NFS-e (e101101) e sua descrição fixa no XSD. */
export const NFSE_NACIONAL_CANCEL_EVENT_CODE = '101101'
export const NFSE_NACIONAL_CANCEL_EVENT_DESCRIPTION = 'Cancelamento de NFS-e'

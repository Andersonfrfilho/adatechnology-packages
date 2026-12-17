import { FiscalValidationError } from '../errors/FiscalError'
import type { NfseNacionalConfig, NfseNacionalData, NfseNacionalLayoutVersion } from '../types'
import {
  NFSE_NACIONAL_DEFAULT_VER_APLIC,
  NFSE_NACIONAL_LAYOUT_VERSION,
  NFSE_NACIONAL_LAYOUT_VERSION_HOMOLOGACAO,
  NFSE_NACIONAL_LAYOUT_VERSION_PRODUCAO,
  NFSE_NACIONAL_NAMESPACE,
  NFSE_NACIONAL_TP_AMB,
} from './NfseNacionalConstants'
import { escapeXml, formatDateBrasilia, formatDateTimeBrasilia, formatDecimal2, onlyDigits } from './NfseNacionalFormat'

export type BuiltDps = {
  /** `Id` do `infDPS` (45 caracteres): DPS + município + tipo de inscrição + CNPJ + série + número. */
  readonly id: string
  /** XML da DPS sem assinatura e sem declaração XML. */
  readonly xml: string
  readonly serie: string
  readonly numero: string
}

const DEFAULT_PERCENTUAL_TRIBUTOS_SIMPLES = '4.50'

export type NfseNacionalLayout = {
  readonly versao: NfseNacionalLayoutVersion
  readonly camposReformaTributaria: boolean
}

/**
 * Decide a versão do leiaute e se os campos da reforma vão no DPS.
 * Sem `layoutVersion`: reforma = `camposReformaTributaria ?? homologação`; sem reforma é 1.00; com reforma é
 * 1.02 em homologação (o que a produção restrita aceita) e 1.01 em produção (comportamento anterior).
 * Com `layoutVersion` 1.01/1.02 a reforma vem ligada salvo `camposReformaTributaria: false`; 1.00 nunca a leva.
 */
export function resolveNfseNacionalLayout(config: NfseNacionalConfig): NfseNacionalLayout {
  const { layoutVersion } = config
  if (layoutVersion === NFSE_NACIONAL_LAYOUT_VERSION_PRODUCAO) {
    if (config.camposReformaTributaria === true) {
      throw new FiscalValidationError('layoutVersion 1.00 não leva os campos da reforma (camposReformaTributaria)', {
        field: 'layoutVersion',
      })
    }
    return { camposReformaTributaria: false, versao: layoutVersion }
  }
  if (layoutVersion !== undefined) {
    return { camposReformaTributaria: config.camposReformaTributaria ?? true, versao: layoutVersion }
  }
  const reforma = config.camposReformaTributaria ?? config.environment !== 'producao'
  if (!reforma) return { camposReformaTributaria: false, versao: NFSE_NACIONAL_LAYOUT_VERSION_PRODUCAO }
  return {
    camposReformaTributaria: true,
    versao: config.environment === 'producao' ? NFSE_NACIONAL_LAYOUT_VERSION : NFSE_NACIONAL_LAYOUT_VERSION_HOMOLOGACAO,
  }
}

/**
 * Monta a DPS (1.00, 1.01 ou 1.02; ver `resolveNfseNacionalLayout`) na ordem exata do `DPS_v1.01.xsd`. Sem espaços entre elementos: o XML assinado
 * não pode ser alterado depois, e a canonicalização fica idêntica ao texto.
 */
export function buildDps(config: NfseNacionalConfig, data: NfseNacionalData, now: Date = new Date()): BuiltDps {
  const cnpj = config.cnpj.replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(cnpj)) {
    throw new FiscalValidationError('cnpj do prestador inválido (14 caracteres)', { field: 'cnpj' })
  }
  assertDigits(config.codigoMunicipioEmissor, 7, 'codigoMunicipioEmissor')
  assertDigits(data.servico.codigoMunicipioPrestacao, 7, 'servico.codigoMunicipioPrestacao')
  assertDigits(data.servico.codigoTributacaoNacional, 6, 'servico.codigoTributacaoNacional')
  if (data.servico.codigoNbs !== undefined) assertDigits(data.servico.codigoNbs, 9, 'servico.codigoNbs')

  const serie = (config.serieDps ?? '1').replace(/^0+(?=\d)/, '')
  if (!/^\d{1,5}$/.test(serie)) {
    throw new FiscalValidationError('serieDps inválida (1 a 5 dígitos)', { field: 'serieDps' })
  }
  const numero = String(data.numeroDps).replace(/^0+(?=\d)/, '')
  if (!/^\d{1,15}$/.test(numero)) {
    throw new FiscalValidationError('numeroDps inválido (1 a 15 dígitos)', { field: 'numeroDps' })
  }
  const versaoAplicativo = config.versaoAplicativo ?? NFSE_NACIONAL_DEFAULT_VER_APLIC
  if (versaoAplicativo.length === 0 || versaoAplicativo.length > 20) {
    throw new FiscalValidationError('versaoAplicativo deve ter de 1 a 20 caracteres', { field: 'versaoAplicativo' })
  }
  const descricao = data.servico.descricao.trim()
  if (descricao.length === 0 || descricao.length > 2000) {
    throw new FiscalValidationError('servico.descricao deve ter de 1 a 2000 caracteres', { field: 'servico.descricao' })
  }

  const tipoInscricao = '2' // CNPJ
  const id = `DPS${config.codigoMunicipioEmissor}${tipoInscricao}${cnpj}${serie.padStart(5, '0')}${numero.padStart(15, '0')}`
  const emissao = data.dataEmissao ?? now
  const competencia = data.dataCompetencia ?? formatDateBrasilia(emissao)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(competencia)) {
    throw new FiscalValidationError('dataCompetencia deve ser AAAA-MM-DD', { field: 'dataCompetencia' })
  }

  const tpAmb = NFSE_NACIONAL_TP_AMB[config.environment]
  const layout = resolveNfseNacionalLayout(config)
  const reforma = layout.camposReformaTributaria
  if (
    layout.versao === NFSE_NACIONAL_LAYOUT_VERSION_HOMOLOGACAO &&
    reforma &&
    data.ibscbs !== false &&
    data.servico.codigoNbs === undefined
  ) {
    throw new FiscalValidationError(
      'servico.codigoNbs é obrigatório no leiaute 1.02 com o grupo IBSCBS (a Sefin recusa com E0322)',
      { field: 'servico.codigoNbs' },
    )
  }
  const issqn = data.issqn ?? {}
  const aliquota =
    issqn.aliquota === undefined ? '' : `<pAliq>${formatDecimal2(issqn.aliquota, 'issqn.aliquota')}</pAliq>`
  const tributosSimples = formatDecimal2(
    data.percentualTributosSimples ?? DEFAULT_PERCENTUAL_TRIBUTOS_SIMPLES,
    'percentualTributosSimples',
  )

  const xml =
    `<DPS xmlns="${NFSE_NACIONAL_NAMESPACE}" versao="${layout.versao}">` +
    `<infDPS Id="${id}">` +
    `<tpAmb>${tpAmb}</tpAmb>` +
    `<dhEmi>${formatDateTimeBrasilia(emissao)}</dhEmi>` +
    `<verAplic>${escapeXml(versaoAplicativo)}</verAplic>` +
    `<serie>${serie}</serie><nDPS>${numero}</nDPS><dCompet>${competencia}</dCompet>` +
    `<tpEmit>1</tpEmit>${reforma ? '<finNFSe>0</finNFSe>' : ''}<cLocEmi>${config.codigoMunicipioEmissor}</cLocEmi>` +
    `<prest><CNPJ>${cnpj}</CNPJ><regTrib><opSimpNac>${config.opcaoSimplesNacional}</opSimpNac>` +
    (config.regimeApuracaoSimples === undefined ? '' : `<regApTribSN>${config.regimeApuracaoSimples}</regApTribSN>`) +
    `<regEspTrib>${config.regimeEspecialTributacao ?? '0'}</regEspTrib></regTrib></prest>` +
    buildTomador(data) +
    (reforma ? `<indDest>0</indDest>` : '') +
    `<serv><locPrest><cLocPrestacao>${data.servico.codigoMunicipioPrestacao}</cLocPrestacao></locPrest>` +
    `<cServ><cTribNac>${data.servico.codigoTributacaoNacional}</cTribNac>` +
    (data.servico.codigoTributacaoMunicipal === undefined
      ? ''
      : `<cTribMun>${escapeXml(data.servico.codigoTributacaoMunicipal)}</cTribMun>`) +
    (!reforma || data.servico.codigoNbs === undefined ? '' : `<cNBS>${data.servico.codigoNbs}</cNBS>`) +
    `<xDescServ>${escapeXml(descricao)}</xDescServ></cServ></serv>` +
    `<valores><vServPrest><vServ>${formatDecimal2(data.servico.valor, 'servico.valor')}</vServ></vServPrest>` +
    `<trib><tribMun><tribISSQN>${issqn.tipo ?? '1'}</tribISSQN><tpRetISSQN>${issqn.retido === true ? '2' : '1'}</tpRetISSQN>${aliquota}</tribMun>` +
    `<totTrib><pTotTribSN>${tributosSimples}</pTotTribSN></totTrib></trib></valores>` +
    (reforma ? buildIbsCbs(data) : '') +
    `</infDPS></DPS>`

  return { id, xml, serie, numero }
}

function buildTomador(data: NfseNacionalData): string {
  const { tomador } = data
  const documento = onlyDigits(tomador.documento)
  const identificacao =
    documento.length === 14
      ? `<CNPJ>${documento}</CNPJ>`
      : documento.length === 11
        ? `<CPF>${documento}</CPF>`
        : undefined
  if (identificacao === undefined) {
    throw new FiscalValidationError('tomador.documento deve ser CPF (11) ou CNPJ (14 dígitos)', {
      field: 'tomador.documento',
    })
  }
  const nome = tomador.nome.trim()
  if (nome.length === 0) throw new FiscalValidationError('tomador.nome é obrigatório', { field: 'tomador.nome' })

  let endereco = ''
  if (tomador.endereco !== undefined) {
    const e = tomador.endereco
    assertDigits(e.codigoMunicipio, 7, 'tomador.endereco.codigoMunicipio')
    const cep = onlyDigits(e.cep)
    assertDigits(cep, 8, 'tomador.endereco.cep')
    endereco =
      `<end><endNac><cMun>${e.codigoMunicipio}</cMun><CEP>${cep}</CEP></endNac>` +
      `<xLgr>${escapeXml(e.logradouro)}</xLgr><nro>${escapeXml(e.numero)}</nro>` +
      (e.complemento === undefined || e.complemento === '' ? '' : `<xCpl>${escapeXml(e.complemento)}</xCpl>`) +
      `<xBairro>${escapeXml(e.bairro)}</xBairro></end>`
  }
  const fone = tomador.telefone === undefined ? '' : onlyDigits(tomador.telefone)
  return (
    `<toma>${identificacao}<xNome>${escapeXml(nome)}</xNome>${endereco}` +
    (fone.length >= 6 ? `<fone>${fone}</fone>` : '') +
    (tomador.email === undefined || tomador.email === '' ? '' : `<email>${escapeXml(tomador.email)}</email>`) +
    `</toma>`
  )
}

function buildIbsCbs(data: NfseNacionalData): string {
  if (data.ibscbs === false) return ''
  const ibs = data.ibscbs ?? {}
  return (
    `<IBSCBS><indFinal>${ibs.indicadorFinal ?? '0'}</indFinal><cIndOp>${ibs.indicadorOperacao ?? '070101'}</cIndOp>` +
    `<valores><trib><CST>${ibs.cst ?? '000'}</CST><cClassTrib>${ibs.classificacaoTributaria ?? '000001'}</cClassTrib></trib></valores></IBSCBS>`
  )
}

function assertDigits(value: string, length: number, field: string): void {
  if (!new RegExp(`^\\d{${length}}$`).test(value)) {
    throw new FiscalValidationError(`${field} deve ter ${length} dígitos`, { field })
  }
}

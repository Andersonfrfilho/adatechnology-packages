/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Pré-visualização offline da DPS da NFS-e Nacional. Usa o mesmo `buildNfseNacionalDps` que o provider usa
 * ao emitir, então o XML mostrado é o que seria assinado — sem assinatura, sem certificado, sem rede.
 */

import {
  FiscalError,
  buildNfseNacionalDps,
  type NfseNacionalConfig,
  type NfseNacionalData,
  type NfseNacionalLayoutVersion,
} from '@adatechnology/fiscal-provider'

import { validateTaxId } from './tax-id.util'

export type PreviewDpsInput = {
  readonly config: Omit<NfseNacionalConfig, 'model' | 'certificadoBase64' | 'certificadoSenha'>
  readonly data: NfseNacionalData
}

export type PreviewDpsResult = {
  readonly id: string
  readonly idLength: number
  readonly versao: NfseNacionalLayoutVersion
  readonly tpAmb: '1' | '2'
  readonly ibscbsIncluido: boolean
  readonly serie: string
  readonly numero: string
  readonly xml: string
  readonly avisos: readonly string[]
}

export class PreviewDpsError extends Error {
  readonly field: string | undefined

  constructor(message: string, field?: string) {
    super(message)
    this.name = 'PreviewDpsError'
    this.field = field
  }
}

export function previewDps(input: PreviewDpsInput, now: Date = new Date()): PreviewDpsResult {
  // `buildDps` nunca lê o certificado: os campos existem só para satisfazer o tipo da config.
  const config: NfseNacionalConfig = {
    ...input.config,
    model: 'nfse-nacional',
    certificadoBase64: '',
    certificadoSenha: '',
  }

  let built: ReturnType<typeof buildNfseNacionalDps>
  try {
    built = buildNfseNacionalDps(config, input.data, now)
  } catch (error) {
    if (error instanceof FiscalError && error.code === 'FISCAL_VALIDATION_ERROR') {
      const field = (error.rawResponse as { field?: string } | null)?.field
      throw new PreviewDpsError(error.message, field)
    }
    throw error
  }

  const versao = /<DPS [^>]*versao="(1\.0[012])"/.exec(built.xml)?.[1] as NfseNacionalLayoutVersion
  const tpAmb = /<tpAmb>([12])<\/tpAmb>/.exec(built.xml)?.[1] as '1' | '2'
  const ibscbsIncluido = built.xml.includes('<IBSCBS>')

  return {
    id: built.id,
    idLength: built.id.length,
    versao,
    tpAmb,
    ibscbsIncluido,
    serie: built.serie,
    numero: built.numero,
    xml: built.xml,
    avisos: collectWarnings(config, input.data, { versao, ibscbsIncluido }),
  }
}

function collectWarnings(
  config: NfseNacionalConfig,
  data: NfseNacionalData,
  built: { versao: string; ibscbsIncluido: boolean },
): string[] {
  const warnings: string[] = []
  const reformaExplicita = config.camposReformaTributaria

  if (config.environment === 'producao') {
    warnings.push('tpAmb 1: esta DPS, se enviada, tem valor fiscal real. Nunca teste em produção.')
  }
  if (built.versao === '1.00') {
    warnings.push(
      'Produção emite versao 1.00 sem finNFSe, indDest e IBSCBS (padrão do SDK com camposReformaTributaria ausente em produção).',
    )
    if (data.servico.codigoNbs !== undefined) {
      warnings.push('servico.codigoNbs foi informado, mas cNBS não vai no XML 1.00: o SDK o descarta sem erro.')
    }
  }
  if (built.versao !== '1.00' && config.environment === 'producao') {
    warnings.push(
      'Campos da reforma ligados em produção: o comentário do SDK diz que a produção real ainda recusa o esquema novo com E1235 (não medido em produção).',
    )
  }
  if (built.versao !== '1.02' && config.environment === 'homologacao') {
    warnings.push(
      `versao ${built.versao} em homologação: medido em dez/2026, a produção restrita recusa 1.00 e 1.01 com E1235 e aceita 1.02 (padrão do SDK em homologação).`,
    )
  }
  if (built.versao === '1.01' && data.servico.codigoNbs === undefined && built.ibscbsIncluido) {
    warnings.push(
      'DPS 1.01 com IBS/CBS sem codigoNbs: no 1.02 a Sefin recusa com E0322 (cNBS obrigatório com IBS/CBS).',
    )
  }
  if (built.ibscbsIncluido) {
    warnings.push(
      'IBS/CBS: o SDK confere só o formato de indFinal, cIndOp, CST e cClassTrib (sem padrão desde o fiscal-provider 0.11). Os códigos da operação são decisão do contador.',
    )
  }
  if (built.versao !== '1.00' && data.ibscbs === false) {
    warnings.push(
      `ibscbs: false com versao ${built.versao}: o SDK omite só o grupo IBSCBS, mas mantém finNFSe e indDest.`,
    )
  }
  if (built.versao !== '1.00' && data.servico.codigoNbs !== undefined) {
    warnings.push(
      'O SDK só confere o formato do NBS: código inexistente na tabela é recusado pela Sefin com E0316 (medido com 101010100). O NBS da atividade é decisão do contador.',
    )
  }
  if (reformaExplicita === undefined && config.layoutVersion === undefined && config.environment === 'homologacao') {
    warnings.push(
      'Em homologação o padrão é ligar a reforma tributária (versao 1.02); em produção o padrão é desligar (versao 1.00).',
    )
  }
  if (data.issqn?.aliquota !== undefined && config.opcaoSimplesNacional !== '1') {
    warnings.push(
      'issqn.aliquota informada para optante do Simples/MEI: o SDK envia pAliq mesmo assim (não a omite sozinho). Omita-a se a apuração é pelo Simples.',
    )
  }

  const prestador = validateTaxId(config.cnpj)
  if (!prestador.valid) warnings.push(`CNPJ do prestador: ${prestador.reason ?? 'inválido'}.`)
  const tomador = validateTaxId(data.tomador.documento)
  if (!tomador.valid) warnings.push(`Documento do tomador: ${tomador.reason ?? 'inválido'}. A API recusaria.`)
  if (data.tomador.endereco === undefined) {
    warnings.push('Tomador sem endereço: o SDK não exige, mas o município pode exigir (não confirmado).')
  }
  if (data.dataEmissao !== undefined) {
    warnings.push(
      'dataEmissao fixada: dhEmi posterior ao instante de processamento é recusada (E0008, fonte não oficial).',
    )
  }
  return warnings
}

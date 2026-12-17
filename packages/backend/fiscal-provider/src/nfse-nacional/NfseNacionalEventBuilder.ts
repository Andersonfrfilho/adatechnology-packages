import { FiscalValidationError } from '../errors/FiscalError'
import {
  NFSE_NACIONAL_ACCESS_KEY_PATTERN,
  NFSE_NACIONAL_CANCEL_EVENT_CODE,
  NFSE_NACIONAL_CANCEL_EVENT_DESCRIPTION,
  NFSE_NACIONAL_DEFAULT_VER_APLIC,
  NFSE_NACIONAL_LAYOUT_VERSION,
  NFSE_NACIONAL_LAYOUT_VERSION_HOMOLOGACAO,
  NFSE_NACIONAL_NAMESPACE,
  NFSE_NACIONAL_TP_AMB,
} from './NfseNacionalConstants'
import { resolveNfseNacionalLayout } from './NfseNacionalDpsBuilder'
import { escapeXml, formatDateTimeBrasilia } from './NfseNacionalFormat'
import type { NfseNacionalConfig } from '../types'

/** Motivo do cancelamento (TSCodJustCanc): 1 erro na emissão · 2 serviço não prestado · 9 outros. */
export type NfseNacionalCancelMotive = '1' | '2' | '9'

export type BuiltCancelEvent = {
  /** `Id` do `infPedReg`: PRE + chave (50) + código do evento (6). */
  readonly id: string
  readonly xml: string
}

export function buildCancelEvent(
  config: NfseNacionalConfig,
  input: { readonly chaveAcesso: string; readonly motivo: NfseNacionalCancelMotive; readonly justificativa: string },
  now: Date = new Date(),
): BuiltCancelEvent {
  if (!NFSE_NACIONAL_ACCESS_KEY_PATTERN.test(input.chaveAcesso)) {
    throw new FiscalValidationError('chaveAcesso da NFS-e deve ter 50 caracteres (dígitos ou letras maiúsculas)', {
      field: 'chaveAcesso',
    })
  }
  const justificativa = input.justificativa.trim()
  if (justificativa.length < 15 || justificativa.length > 255) {
    throw new FiscalValidationError('justificativa do cancelamento deve ter de 15 a 255 caracteres', {
      field: 'justificativa',
    })
  }
  const versaoAplicativo = config.versaoAplicativo ?? NFSE_NACIONAL_DEFAULT_VER_APLIC
  if (versaoAplicativo.length === 0 || versaoAplicativo.length > 20) {
    throw new FiscalValidationError('versaoAplicativo deve ter de 1 a 20 caracteres', { field: 'versaoAplicativo' })
  }
  // O evento acompanha o 1.02 quando a DPS vai em 1.02 (produção restrita); fora disso segue o 1.01 de antes.
  const versao =
    resolveNfseNacionalLayout(config).versao === NFSE_NACIONAL_LAYOUT_VERSION_HOMOLOGACAO
      ? NFSE_NACIONAL_LAYOUT_VERSION_HOMOLOGACAO
      : NFSE_NACIONAL_LAYOUT_VERSION
  const cnpj = config.cnpj.replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  const id = `PRE${input.chaveAcesso}${NFSE_NACIONAL_CANCEL_EVENT_CODE}`
  const xml =
    `<pedRegEvento xmlns="${NFSE_NACIONAL_NAMESPACE}" versao="${versao}">` +
    `<infPedReg Id="${id}"><tpAmb>${NFSE_NACIONAL_TP_AMB[config.environment]}</tpAmb>` +
    `<verAplic>${escapeXml(versaoAplicativo)}</verAplic>` +
    `<dhEvento>${formatDateTimeBrasilia(now)}</dhEvento><CNPJAutor>${cnpj}</CNPJAutor>` +
    `<chNFSe>${input.chaveAcesso}</chNFSe>` +
    `<e${NFSE_NACIONAL_CANCEL_EVENT_CODE}><xDesc>${NFSE_NACIONAL_CANCEL_EVENT_DESCRIPTION}</xDesc>` +
    `<cMotivo>${input.motivo}</cMotivo><xMotivo>${escapeXml(justificativa)}</xMotivo></e${NFSE_NACIONAL_CANCEL_EVENT_CODE}>` +
    `</infPedReg></pedRegEvento>`
  return { id, xml }
}

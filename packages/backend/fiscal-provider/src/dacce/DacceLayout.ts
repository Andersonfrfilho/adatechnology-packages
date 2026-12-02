/**
 * Copyright (c) 2026 Ada Technology.
 * Licensed under the MIT License.
 */

import { FISCAL_SHEET_COLUMNS, type FiscalSheet, type FiscalSheetSection } from '../fiscal-sheet/FiscalSheet.types'
import { CNPJ_PATTERN, formatCnpjForDisplay, normalizeTaxId } from '../sefaz/SefazTaxId'
import type { CorrectionLetterDocument } from './CorrectionLetterXml'

/** O mesmo aviso do DAMDFE: documento de homologação não vale como fiscal. */
export const DACCE_HOMOLOGATION_LEGEND = 'AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL'

const FIELDS_PER_ROW = 4
const ROW_FIELD_WIDTH = FISCAL_SHEET_COLUMNS / FIELDS_PER_ROW
const ACCESS_KEY_GROUP_SIZE = 4
const CPF_PATTERN = /^\d{11}$/u
const DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}:\d{2}))?/u

export function buildDacceSheet(document: CorrectionLetterDocument): FiscalSheet {
  return {
    accessKeyGrouped: formatAccessKey(document.accessKey),
    barcodeValue: document.accessKey,
    emitter: { lines: [`CNPJ ${formatTaxId(document.authorTaxId)}`] },
    ...(document.environment === 'homologation' ? { legend: DACCE_HOMOLOGATION_LEGEND } : {}),
    metaLine: `NF-E NÚMERO ${document.number}   SÉRIE ${document.series}   SEQUÊNCIA ${document.sequence}   EVENTO ${formatDateTime(document.occurredAt)}`,
    ...(document.protocol === ''
      ? {}
      : {
          protocolLabel: 'PROTOCOLO DE REGISTRO DO EVENTO',
          protocol:
            document.registeredAt === ''
              ? document.protocol
              : `${document.protocol} - ${formatDateTime(document.registeredAt)}`,
        }),
    sections: buildSections(document),
    subtitle: 'CARTA DE CORREÇÃO ELETRÔNICA - Documento Auxiliar',
    title: 'DACCE',
  }
}

function buildSections(document: CorrectionLetterDocument): readonly FiscalSheetSection[] {
  return [
    {
      rows: [
        {
          fields: [
            { label: 'NÚMERO DA NF-E', value: document.number, width: ROW_FIELD_WIDTH },
            { label: 'SÉRIE', value: document.series, width: ROW_FIELD_WIDTH },
            { label: 'SEQUÊNCIA DO EVENTO', value: document.sequence, width: ROW_FIELD_WIDTH },
            { label: 'DATA DO EVENTO', value: formatDateTime(document.occurredAt), width: ROW_FIELD_WIDTH },
          ],
        },
      ],
      title: 'DADOS DA NF-E E DO EVENTO',
    },
    buildTextSection({ title: 'CORREÇÃO', value: document.correctionText }),
    ...(document.conditionsOfUse === ''
      ? []
      : [buildTextSection({ title: 'CONDIÇÕES DE USO', value: document.conditionsOfUse })]),
  ]
}

/** Texto livre do emitente: quebra em linhas e a caixa cresce, em vez de cortar. */
function buildTextSection(input: { readonly title: string; readonly value: string }): FiscalSheetSection {
  return {
    rows: [{ fields: [{ label: 'TEXTO', multiline: true, value: input.value, width: FISCAL_SHEET_COLUMNS }] }],
    title: input.title,
  }
}

function formatAccessKey(accessKey: string): string {
  return (accessKey.match(new RegExp(`.{1,${ACCESS_KEY_GROUP_SIZE}}`, 'gu')) ?? []).join(' ')
}

/** O instante já vem no fuso do emitente: converter para UTC mudaria a data impressa. */
function formatDateTime(value: string): string {
  const parts = DATE_TIME_PATTERN.exec(value)
  if (parts === null) return value
  const [, year, month, day, time] = parts
  const date = `${day}/${month}/${year}`
  return time === undefined ? date : `${date} ${time}`
}

/** A guarda é de conjunto, nunca de comprimento: CNPJ alfanumérico não pode sair sob a máscara do CPF. */
function formatTaxId(value: string): string {
  const normalized = normalizeTaxId(value)
  if (CNPJ_PATTERN.test(normalized)) return formatCnpjForDisplay(normalized)
  if (CPF_PATTERN.test(normalized)) {
    return `${normalized.slice(0, 3)}.${normalized.slice(3, 6)}.${normalized.slice(6, 9)}-${normalized.slice(9)}`
  }
  return value
}

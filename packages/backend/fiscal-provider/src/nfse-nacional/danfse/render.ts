import PDFDocument from 'pdfkit'
import QRCode from 'qrcode'

import { formatAmount, formatDateTime, formatPercent, formatTaxId, groupAccessKey } from './format'
import { parseNfseNacionalXmlForDanfse } from './parse'
import type { DanfseDocument, DanfseRate } from './types'

export const NFSE_NACIONAL_CONSULTA_PUBLICA_URL = 'https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave='
export const NFSE_NACIONAL_DANFSE_HOMOLOGATION_LEGEND = 'AMBIENTE DE PRODUÇÃO RESTRITA - SEM VALOR FISCAL'
const CANCELLED_STAMP = 'CANCELADA'

export type RenderNfseNacionalDanfseInput = {
  /** Cor de destaque (títulos e filete). Sóbria por padrão; a marca da empresa pode sobrescrever. */
  readonly accentColor?: string
  /**
   * Carimbo "CANCELADA" em diagonal em todas as páginas, para a nota com evento de cancelamento homologado.
   * Só muda o PDF: o XML autorizado não é tocado (quem chama decide pelo evento, o SDK não consulta a Sefin aqui).
   */
  readonly cancelled?: boolean
  readonly compress?: boolean
  /** Prefixo da consulta pública; a chave de acesso é anexada. Padrão: Consulta Pública do Sistema Nacional. */
  readonly consultaUrlPrefix?: string
  /** Logo da empresa emitente (PNG/JPEG). Ilegível ou ausente: o cabeçalho sai sem ele. */
  readonly logo?: Buffer | null
  /** Rodapé livre (ex.: aviso de que o PDF é gerado a partir do XML autorizado). */
  readonly notice?: string
  /** XML autorizado devolvido pelo Sistema Nacional. */
  readonly xml: string
}

export type NfseNacionalDanfsePdf = { readonly bytes: Buffer; readonly pageCount: number }

const MARGIN = 28
const PAGE_WIDTH = 595.28
const PAGE_BOTTOM = 800
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2
const COLUMNS = 12
const COLUMN_WIDTH = CONTENT_WIDTH / COLUMNS
const REGULAR = 'Helvetica'
const BOLD = 'Helvetica-Bold'
const INK = '#111827'
const MUTED = '#64748b'
const HAIRLINE = '#cbd5e1'
const SOFT = '#f1f5f9'
const DEFAULT_ACCENT = '#1e3a5f'
const FIELD_HEIGHT = 27
const TITLE_HEIGHT = 13
const QR_SIZE = 74

type Field = {
  readonly emphasis?: boolean
  readonly label: string
  readonly multiline?: boolean
  readonly value: string
  readonly width: number
}
type Section = { readonly rows: readonly (readonly Field[])[]; readonly title: string }
type Cursor = { y: number }

/**
 * DANFSe gerado a partir do XML autorizado, no desenho do documento do portal nacional: cabeçalho com marca,
 * título e QR de consulta, faixa de identificação e seções em caixas. Não é o DANFSe oficial — por isso o
 * `notice` existe: quem entrega o PDF diz de onde ele veio.
 */
export async function renderNfseNacionalDanfse(input: RenderNfseNacionalDanfseInput): Promise<NfseNacionalDanfsePdf> {
  const data = parseNfseNacionalXmlForDanfse(input.xml)
  const accent = input.accentColor ?? DEFAULT_ACCENT
  const qr = await QRCode.toBuffer(
    `${input.consultaUrlPrefix ?? NFSE_NACIONAL_CONSULTA_PUBLICA_URL}${data.accessKey}`,
    {
      margin: 0,
      type: 'png',
      width: 300,
    },
  )
  const doc = new PDFDocument({
    bufferPages: true,
    compress: input.compress ?? true,
    margin: MARGIN,
    size: 'A4',
  })
  doc.info.Title = `DANFSe ${data.accessKey}`
  const cursor: Cursor = { y: MARGIN }

  drawHeader({ accent, cursor, data, doc, logo: input.logo ?? null, qr })
  if (data.environment === 'homologation') {
    doc.fillColor('#b00020').font(BOLD).fontSize(9.5)
    doc.text(NFSE_NACIONAL_DANFSE_HOMOLOGATION_LEGEND, MARGIN, cursor.y + 1, { align: 'center', width: CONTENT_WIDTH })
    cursor.y += 16
  }
  drawSummary({ cursor, data, doc })
  for (const section of buildSections(data)) drawSection({ accent, cursor, doc, section })
  drawFooters({ doc, notice: input.notice ?? '' })
  if (input.cancelled === true) drawCancelledStamp(doc)

  const pageCount = doc.bufferedPageRange().count
  return { bytes: await toBuffer(doc), pageCount }
}

function drawHeader(input: {
  readonly accent: string
  readonly cursor: Cursor
  readonly data: DanfseDocument
  readonly doc: PDFKit.PDFDocument
  readonly logo: Buffer | null
  readonly qr: Buffer
}): void {
  const { accent, cursor, data, doc } = input
  const top = cursor.y
  const textLeft = MARGIN + (input.logo === null ? 0 : 74)
  if (input.logo !== null) {
    safeImage(doc, input.logo, MARGIN, top + 2, { fit: [64, 64], align: 'center', valign: 'center' })
  }
  const identityWidth = 232 - (textLeft - MARGIN)
  doc.fillColor(INK).font(BOLD).fontSize(10.5)
  doc.text(data.emitter.name, textLeft, top + 2, { width: identityWidth, height: 36, ellipsis: true })
  const nameHeight = Math.min(doc.heightOfString(data.emitter.name, { width: identityWidth }), 36)
  doc.fillColor(MUTED).font(REGULAR).fontSize(7)
  const lines = [`CNPJ ${formatTaxId(data.emitter.taxId)}`, data.emitter.address, data.emitter.contact].filter(
    (line) => line.trim() !== '',
  )
  let y = top + 4 + nameHeight
  for (const line of lines) {
    doc.text(line, textLeft, y, { width: identityWidth })
    y += doc.heightOfString(line, { width: identityWidth }) + 1.5
  }

  const rightEdge = PAGE_WIDTH - MARGIN
  const qrLeft = rightEdge - QR_SIZE
  const titleLeft = MARGIN + 250
  const titleWidth = qrLeft - titleLeft - 10
  doc.fillColor(accent).font(BOLD).fontSize(19)
  doc.text('DANFSe', titleLeft, top, { width: titleWidth, align: 'right' })
  doc.fillColor(MUTED).font(REGULAR).fontSize(6.8)
  doc.text('Documento Auxiliar da Nota Fiscal de Serviço Eletrônica', titleLeft, top + 26, {
    width: titleWidth,
    align: 'right',
  })
  doc.fillColor(INK).font(BOLD).fontSize(9)
  doc.text(`NFS-e nº ${data.number}`, titleLeft, top + 40, { width: titleWidth, align: 'right' })
  doc.fillColor(MUTED).font(REGULAR).fontSize(7)
  doc.text(`Competência ${formatDateTime(data.competence)}`, titleLeft, top + 53, { width: titleWidth, align: 'right' })
  doc.text(`Emissão ${formatDateTime(data.issuedAt)}`, titleLeft, top + 63, { width: titleWidth, align: 'right' })

  doc.rect(qrLeft - 3, top - 3, QR_SIZE + 6, QR_SIZE + 6).stroke(HAIRLINE)
  safeImage(doc, input.qr, qrLeft, top, { fit: [QR_SIZE, QR_SIZE] })
  doc.fillColor(MUTED).font(REGULAR).fontSize(5.2)
  doc.text('Consulta pública da NFS-e', qrLeft - 8, top + QR_SIZE + 6, { width: QR_SIZE + 16, align: 'center' })

  cursor.y = top + 100
  doc.rect(MARGIN, cursor.y, CONTENT_WIDTH, 2).fill(accent)
  cursor.y += 8
}

function drawSummary(input: {
  readonly cursor: Cursor
  readonly data: DanfseDocument
  readonly doc: PDFKit.PDFDocument
}): void {
  const { cursor, data, doc } = input
  doc.rect(MARGIN, cursor.y, CONTENT_WIDTH, FIELD_HEIGHT * 2).fill(SOFT)
  drawRow({
    background: SOFT,
    cursor,
    doc,
    fields: [{ emphasis: true, label: 'CHAVE DE ACESSO DA NFS-e', value: groupAccessKey(data.accessKey), width: 12 }],
  })
  drawRow({
    background: SOFT,
    cursor,
    doc,
    fields: [
      { label: 'Nº DA NFS-e', value: data.number, width: 2 },
      { label: 'Nº NACIONAL DA NFS-e', value: data.nationalNumber, width: 2 },
      {
        label: 'SÉRIE / Nº DA DPS',
        value: [data.dps.series, data.dps.number].filter((p) => p !== '').join(' / '),
        width: 4,
      },
      { label: 'MUNICÍPIO EMITENTE', value: data.municipality, width: 2 },
      { label: 'EMISSÃO DA DPS', value: formatDateTime(data.dps.issuedAt), width: 2 },
    ],
  })
  cursor.y += 8
}

function buildSections(data: DanfseDocument): readonly Section[] {
  const sections: Section[] = [
    {
      rows: [
        [
          { emphasis: true, label: 'RAZÃO SOCIAL', value: data.emitter.name, width: 8 },
          { label: 'CNPJ', value: formatTaxId(data.emitter.taxId), width: 4 },
        ],
        [
          { label: 'ENDEREÇO', multiline: true, value: data.emitter.address, width: 8 },
          { label: 'CONTATO', multiline: true, value: data.emitter.contact, width: 4 },
        ],
        ...(data.emitter.regime === ''
          ? []
          : [
              [
                {
                  label: 'SIMPLES NACIONAL NA DATA DE COMPETÊNCIA',
                  multiline: true,
                  value: data.emitter.regime,
                  width: 12,
                },
              ],
            ]),
      ],
      title: 'PRESTADOR DO SERVIÇO',
    },
    {
      rows: [
        [
          { emphasis: true, label: 'RAZÃO SOCIAL', value: data.taker.name, width: 8 },
          { label: 'CNPJ / CPF', value: formatTaxId(data.taker.taxId), width: 4 },
        ],
        ...(data.taker.address.line === ''
          ? []
          : [
              [
                { label: 'ENDEREÇO', multiline: true, value: data.taker.address.line, width: 6 },
                { label: 'CÓDIGO IBGE DO MUNICÍPIO', value: data.taker.address.cityIbgeCode, width: 3 },
                { label: 'CEP', value: data.taker.address.postalCode, width: 3 },
              ],
            ]),
      ],
      title: 'TOMADOR DO SERVIÇO',
    },
    {
      rows: [
        [
          {
            label: 'CÓDIGO DE TRIBUTAÇÃO NACIONAL',
            multiline: true,
            value: [data.service.nationalTaxationCode, data.service.nationalTaxationName]
              .filter((p) => p !== '')
              .join(' - '),
            width: 7,
          },
          { label: 'CÓDIGO NBS', multiline: true, value: data.service.nbs, width: 5 },
        ],
        [{ label: 'LOCAL DA PRESTAÇÃO', value: data.service.municipality, width: 12 }],
        [{ label: 'DESCRIÇÃO DO SERVIÇO', multiline: true, value: data.service.description, width: 12 }],
      ],
      title: 'SERVIÇO PRESTADO',
    },
    {
      rows: [
        [
          { label: 'TRIBUTAÇÃO DO ISSQN', value: data.service.taxationType, width: 4 },
          {
            label: 'MUNICÍPIO DE INCIDÊNCIA',
            value: data.service.incidenceMunicipality || data.service.municipality,
            width: 4,
          },
          { label: 'REGIME ESPECIAL DE TRIBUTAÇÃO', value: data.service.specialRegime, width: 4 },
        ],
        // O XML do Simples Nacional não traz base, alíquota nem ISS: a folha só informa o que existe.
        ...(data.simplesNational && data.amounts.issqn === ''
          ? []
          : [
              [
                { label: 'BASE DE CÁLCULO DO ISSQN', value: formatAmount(data.amounts.calculationBase), width: 4 },
                { label: 'ALÍQUOTA APLICADA', value: formatPercent(data.amounts.issqnRate), width: 4 },
                { label: 'ISSQN APURADO', value: formatAmount(data.amounts.issqn), width: 4 },
              ],
            ]),
        [{ label: 'RETENÇÃO DO ISSQN', value: data.service.withheld ? 'Retido' : 'Não retido', width: 12 }],
      ],
      title: 'TRIBUTAÇÃO MUNICIPAL (ISSQN)',
    },
  ]
  if (data.ibscbs !== undefined) sections.push(buildIbsCbsSection(data.ibscbs, data))
  sections.push({
    rows: [
      [
        { emphasis: true, label: 'VALOR DO SERVIÇO', value: formatAmount(data.amounts.service), width: 6 },
        { emphasis: true, label: 'VALOR LÍQUIDO DA NFS-e', value: formatAmount(data.amounts.net), width: 6 },
      ],
      ...(data.amounts.approximateTaxRate === ''
        ? []
        : [
            [
              {
                label: 'TOTAIS APROXIMADOS DOS TRIBUTOS (LEI Nº 12.741/2012) - SIMPLES NACIONAL',
                value: formatPercent(data.amounts.approximateTaxRate),
                width: 12,
              },
            ],
          ]),
    ],
    title: 'VALOR TOTAL DA NFS-e',
  })
  return sections
}

// Só códigos cuja descrição está na tabela oficial; o resto sai como "Cód. N", nunca com descrição de outro código.
const CST_TEXT: Readonly<Record<string, string>> = { '000': '000 - Tributação integral' }
const CLASS_TEXT: Readonly<Record<string, string>> = {
  '000001': '000001 - Situações tributadas integralmente pelo IBS e CBS.',
}
const OPERATION_TEXT: Readonly<Record<string, string>> = { '070101': '070101 - Serviço de transporte de carga' }

function describeCode(table: Readonly<Record<string, string>>, code: string): string {
  if (code === '') return ''
  return Object.hasOwn(table, code) ? table[code]! : `Cód. ${code}`
}

/** Texto impresso para CST, cClassTrib e cIndOp: descrição da tabela quando conhecida, senão "Cód. N". */
export function describeIbsCbsCodes(ibs: {
  readonly classification: string
  readonly cst: string
  readonly operationIndicator: string
}): { readonly classification: string; readonly cst: string; readonly operation: string } {
  return {
    classification: describeCode(CLASS_TEXT, ibs.classification),
    cst: describeCode(CST_TEXT, ibs.cst),
    operation: describeCode(OPERATION_TEXT, ibs.operationIndicator),
  }
}

function rateText(value: DanfseRate): string {
  if (value.rate === '') return ''
  return `${formatPercent(value.rate)} (efetiva ${formatPercent(value.effectiveRate === '' ? value.rate : value.effectiveRate)})`
}

function buildIbsCbsSection(ibs: NonNullable<DanfseDocument['ibscbs']>, data: DanfseDocument): Section {
  const codes = describeIbsCbsCodes(ibs)
  return {
    rows: [
      [
        { label: 'CST', value: codes.cst, width: 6 },
        {
          label: 'CLASSIFICAÇÃO TRIBUTÁRIA',
          multiline: true,
          value: codes.classification,
          width: 6,
        },
      ],
      [
        {
          label: 'INDICADOR DE OPERAÇÃO',
          value: codes.operation,
          width: 6,
        },
        {
          label: 'BASE DE CÁLCULO IBS/CBS',
          value: formatAmount(ibs.calculationBase || data.amounts.service),
          width: 6,
        },
      ],
      [
        { label: 'ALÍQUOTA IBS ESTADUAL', value: rateText(ibs.ibsState), width: 4 },
        { label: 'ALÍQUOTA IBS MUNICIPAL', value: rateText(ibs.ibsMunicipal), width: 4 },
        { label: 'ALÍQUOTA CBS', value: rateText(ibs.cbs), width: 4 },
      ],
      [
        { label: 'IBS ESTADUAL', value: formatAmount(ibs.ibsState.amount), width: 4 },
        { label: 'IBS MUNICIPAL', value: formatAmount(ibs.ibsMunicipal.amount), width: 4 },
        { label: 'CBS', value: formatAmount(ibs.cbs.amount), width: 4 },
      ],
    ],
    title: 'TRIBUTAÇÃO IBS / CBS',
  }
}

function drawSection(input: {
  readonly accent: string
  readonly cursor: Cursor
  readonly doc: PDFKit.PDFDocument
  readonly section: Section
}): void {
  const { accent, cursor, doc, section } = input
  ensureSpace({ cursor, doc, height: TITLE_HEIGHT + FIELD_HEIGHT })
  doc.rect(MARGIN, cursor.y, CONTENT_WIDTH, TITLE_HEIGHT).fill(accent)
  doc.fillColor('#ffffff').font(BOLD).fontSize(6.8)
  doc.text(section.title, MARGIN + 5, cursor.y + 3.6, { characterSpacing: 0.5, width: CONTENT_WIDTH - 10 })
  cursor.y += TITLE_HEIGHT
  for (const row of section.rows) drawRow({ cursor, doc, fields: row })
  cursor.y += 7
}

function drawRow(input: {
  readonly background?: string
  readonly cursor: Cursor
  readonly doc: PDFKit.PDFDocument
  readonly fields: readonly Field[]
}): void {
  const { cursor, doc, fields } = input
  const declared = fields.reduce((total, field) => total + field.width, 0)
  const columnsOf = (field: Field, index: number): number =>
    index === fields.length - 1 ? field.width + COLUMNS - declared : field.width
  const valueFont = (field: Field): void => {
    doc.font(field.emphasis === true ? BOLD : REGULAR).fontSize(field.emphasis === true ? 9.5 : 8.5)
  }
  const height = Math.max(
    FIELD_HEIGHT,
    ...fields.map((field, index) => {
      if (field.multiline !== true) return FIELD_HEIGHT
      valueFont(field)
      return 13 + doc.heightOfString(field.value, { width: columnsOf(field, index) * COLUMN_WIDTH - 10 }) + 4
    }),
  )
  ensureSpace({ cursor, doc, height })
  let left = MARGIN
  for (const [index, field] of fields.entries()) {
    const width = columnsOf(field, index) * COLUMN_WIDTH
    doc.rect(left, cursor.y, width, height).lineWidth(0.5).stroke(HAIRLINE)
    doc.fillColor(MUTED).font(REGULAR).fontSize(5.4)
    doc.text(field.label, left + 5, cursor.y + 4, {
      characterSpacing: 0.25,
      ellipsis: true,
      height: 8,
      lineBreak: false,
      width: width - 10,
    })
    doc.fillColor(INK)
    valueFont(field)
    doc.text(
      field.value === '' ? '-' : field.value,
      left + 5,
      cursor.y + 13,
      field.multiline === true
        ? { width: width - 10 }
        : { ellipsis: true, height: 12, lineBreak: false, width: width - 10 },
    )
    left += width
  }
  cursor.y += height
}

function drawCancelledStamp(doc: PDFKit.PDFDocument): void {
  const range = doc.bufferedPageRange()
  for (let page = 0; page < range.count; page += 1) {
    doc.switchToPage(range.start + page)
    doc.page.margins.bottom = 0
    doc.save()
    doc.rotate(-35, { origin: [PAGE_WIDTH / 2, 421] })
    doc.fillColor('#b00020').fillOpacity(0.18).font(BOLD).fontSize(88)
    // Sem `width`: com largura o pdfkit quebra a palavra; centraliza pela largura medida.
    const width = doc.widthOfString(CANCELLED_STAMP)
    doc.text(CANCELLED_STAMP, (PAGE_WIDTH - width) / 2, 421 - 44, { lineBreak: false })
    doc.restore()
  }
}

function drawFooters(input: { readonly doc: PDFKit.PDFDocument; readonly notice: string }): void {
  const { doc, notice } = input
  const range = doc.bufferedPageRange()
  for (let page = 0; page < range.count; page += 1) {
    doc.switchToPage(range.start + page)
    // A margem inferior de 28pt faz o pdfkit abrir página nova ao escrever no rodapé: zera para desenhar nele.
    doc.page.margins.bottom = 0
    doc.fillColor(MUTED).font(REGULAR).fontSize(6.2)
    if (notice !== '') doc.text(notice, MARGIN, 812, { lineBreak: false, width: CONTENT_WIDTH - 70 })
    doc.text(`Página ${page + 1} de ${range.count}`, PAGE_WIDTH - MARGIN - 70, 812, {
      align: 'right',
      lineBreak: false,
      width: 70,
    })
  }
}

function ensureSpace(input: {
  readonly cursor: Cursor
  readonly doc: PDFKit.PDFDocument
  readonly height: number
}): void {
  if (input.cursor.y + input.height <= PAGE_BOTTOM) return
  input.doc.addPage()
  input.cursor.y = MARGIN
}

/** Decoração nunca derruba documento fiscal: imagem ilegível sai do papel, o documento continua. */
function safeImage(
  doc: PDFKit.PDFDocument,
  image: Buffer,
  x: number,
  y: number,
  options: PDFKit.Mixins.ImageOption,
): void {
  try {
    doc.image(image, x, y, options)
  } catch {
    return
  }
}

function toBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
    doc.end()
  })
}

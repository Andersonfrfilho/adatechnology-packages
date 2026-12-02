/**
 * Copyright (c) 2026 Ada Technology.
 * Licensed under the MIT License.
 */

import bwipjs from 'bwip-js'

import { drawFiscalSheet } from '../fiscal-sheet/FiscalSheetPdf'
import { parseCorrectionLetterXml } from './CorrectionLetterXml'
import { buildDacceSheet } from './DacceLayout'

const BARCODE_SCALE = 3
const BARCODE_HEIGHT = 12

export type BuildDaccePdfParams = {
  /** XML do evento: `procEventoNFe` (evento + retorno) ou o `evento` avulso. */
  readonly xml: string
  readonly compress?: boolean
}

export type DaccePdfResult = {
  readonly bytes: Buffer
  readonly pageCount: number
  readonly mimeType: 'application/pdf'
}

/**
 * Sem logo e sem QR Code: o evento é do emitente da NF-e, e o layout oficial não publica um.
 * O `code128` do bwip-js alterna Code Set sozinho, o que cobre a chave com letras do CNPJ alfanumérico.
 */
export async function buildDaccePdf(params: BuildDaccePdfParams): Promise<DaccePdfResult> {
  const sheet = buildDacceSheet(parseCorrectionLetterXml(params.xml))
  const accessKeyBarcode = await bwipjs.toBuffer({
    bcid: 'code128',
    height: BARCODE_HEIGHT,
    includetext: false,
    scale: BARCODE_SCALE,
    text: sheet.barcodeValue,
  })
  const document = await drawFiscalSheet({
    ...(params.compress === undefined ? {} : { compress: params.compress }),
    documentTitle: `DACCE ${sheet.barcodeValue}`,
    images: { accessKey: accessKeyBarcode, qrCode: null },
    logo: null,
    sheet,
  })

  return { bytes: document.bytes, pageCount: document.pageCount, mimeType: 'application/pdf' }
}

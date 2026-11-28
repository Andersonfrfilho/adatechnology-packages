/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ReportGroup } from './schemas'

export type SpendRow = {
  /** Id do fornecedor, `itemRef` (ou nome do item livre) ou `aaaa-mm`, conforme o agrupamento. */
  readonly key: string
  readonly label: string
  readonly receiptCount: number
  readonly lineCount: number
  /** Soma das linhas mais o rateio de frete e desconto (o que saiu do caixa). */
  readonly total: string
}

export type SpendReport = {
  readonly from: string
  readonly to: string
  readonly groupBy: ReportGroup
  readonly rows: readonly SpendRow[]
  readonly total: string
  readonly receiptCount: number
}

export type SupplierPerformanceRow = {
  readonly supplierId: string
  readonly supplierName: string
  readonly orderCount: number
  /** Pedidos com previsão que chegaram (primeiro recebimento) até a data prevista. */
  readonly onTimeCount: number
  readonly lateCount: number
  /** Média de dias de atraso entre os atrasados. */
  readonly averageDaysLate: string | null
  /** Linhas de recebimento com divergência de quantidade ou preço. */
  readonly divergentLineCount: number
  readonly receivedLineCount: number
  readonly total: string
}

export type SupplierPerformanceReport = {
  readonly from: string
  readonly to: string
  readonly rows: readonly SupplierPerformanceRow[]
}

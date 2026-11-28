/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Rascunho da conferência de chegada: começa com o que falta chegar de cada linha, a NF-e preenche quantidade,
 * preço, lote e validade, e vira o `ReceiveInput` do módulo só com as linhas que chegaram.
 */

import { compare, parseDecimal } from '@adatechnology/recipe-contracts'
import {
  type Divergence,
  type NfePreview,
  type PurchaseOrder,
  type ReceiveInput,
} from '@adatechnology/purchase-contracts'

export type ReceiveRow = {
  readonly orderLineId: string
  readonly itemName: string
  readonly purchaseUnit: string
  readonly orderedPrice: string
  readonly pendingQuantity: string
  /** Texto do contrato (ponto decimal) ou vazio = não chegou. */
  readonly quantity: string
  readonly unitPrice: string
  readonly batchCode: string
  readonly expiresAt: string
  readonly divergenceReason: string
}

export type ReceiveExtras = {
  readonly invoiceNumber: string
  readonly invoiceKey: string
  readonly freight: string
  readonly discount: string
  readonly notes: string
  readonly installments: readonly { readonly dueDate: string; readonly amount: string }[]
}

export function buildReceiveRows(order: PurchaseOrder): ReceiveRow[] {
  return order.lines
    .filter((line) => !isZero(line.pendingQuantity))
    .map((line) => ({
      orderLineId: line.id,
      itemName: line.itemName,
      purchaseUnit: line.purchaseUnit,
      orderedPrice: line.unitPrice,
      pendingQuantity: line.pendingQuantity,
      quantity: line.pendingQuantity,
      unitPrice: line.unitPrice,
      batchCode: '',
      expiresAt: '',
      divergenceReason: '',
    }))
}

/** Preenche com a nota as linhas que ela casou; devolve também quantas linhas da nota ficaram sem par. */
export function applyNfePreview(
  rows: readonly ReceiveRow[],
  preview: NfePreview,
): { readonly rows: ReceiveRow[]; readonly unmatched: number; readonly matched: number } {
  const byLine = new Map(preview.lines.filter((line) => line.orderLineId).map((line) => [line.orderLineId!, line]))
  const next = rows.map((row) => {
    const line = byLine.get(row.orderLineId)
    if (!line) return { ...row, quantity: '' }
    return {
      ...row,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      batchCode: line.batchCode ?? row.batchCode,
      expiresAt: line.expiresAt ?? row.expiresAt,
    }
  })
  const matched = next.filter((row) => byLine.has(row.orderLineId)).length
  return { rows: next, matched, unmatched: preview.lines.length - matched }
}

export function rowDivergence(row: ReceiveRow): Divergence {
  if (row.quantity === '') return 'none'
  const quantity = compare(parseDecimal(row.quantity), parseDecimal(row.pendingQuantity)) !== 0
  const price = row.unitPrice !== '' && compare(parseDecimal(row.unitPrice), parseDecimal(row.orderedPrice)) !== 0
  if (quantity && price) return 'both'
  if (quantity) return 'quantity'
  return price ? 'price' : 'none'
}

export function toReceiveInput(params: {
  readonly rows: readonly ReceiveRow[]
  readonly extras: ReceiveExtras
  readonly idempotencyKey: string
}): ReceiveInput | null {
  const lines = params.rows
    .filter((row) => row.quantity !== '' && !isZero(row.quantity))
    .map((row) => ({
      orderLineId: row.orderLineId,
      quantity: row.quantity,
      ...(row.unitPrice !== '' ? { unitPrice: row.unitPrice } : {}),
      ...(row.batchCode.trim() !== '' ? { batchCode: row.batchCode.trim() } : {}),
      ...(row.expiresAt !== '' ? { expiresAt: row.expiresAt } : {}),
      ...(row.divergenceReason.trim() !== '' ? { divergenceReason: row.divergenceReason.trim() } : {}),
    }))
  if (lines.length === 0) return null
  const { extras } = params
  return {
    lines,
    idempotencyKey: params.idempotencyKey,
    ...(extras.invoiceNumber.trim() !== '' ? { invoiceNumber: extras.invoiceNumber.trim() } : {}),
    ...(extras.invoiceKey.trim() !== '' ? { invoiceKey: extras.invoiceKey.trim() } : {}),
    ...(extras.freight !== '' ? { freight: extras.freight } : {}),
    ...(extras.discount !== '' ? { discount: extras.discount } : {}),
    ...(extras.notes.trim() !== '' ? { notes: extras.notes.trim() } : {}),
    ...(extras.installments.length > 0 ? { installments: [...extras.installments] } : {}),
  }
}

function isZero(value: string): boolean {
  return compare(parseDecimal(value), parseDecimal('0')) === 0
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import type { NfePreview, PurchaseOrder } from '@adatechnology/purchase-contracts'

import { applyNfePreview, buildReceiveRows, rowDivergence, toReceiveInput } from './receiveDraft'

const ORDER = {
  id: 'o1',
  number: 12,
  lines: [
    { id: 'l1', itemName: 'Tomate', purchaseUnit: 'cx', unitPrice: '80.0000', pendingQuantity: '2.0000' },
    { id: 'l2', itemName: 'Cebola', purchaseUnit: 'sc', unitPrice: '50.0000', pendingQuantity: '0.0000' },
    { id: 'l3', itemName: 'Alho', purchaseUnit: 'kg', unitPrice: '30.0000', pendingQuantity: '1.5000' },
  ],
} as unknown as PurchaseOrder

const EXTRAS = { invoiceNumber: '', invoiceKey: '', freight: '', discount: '', notes: '', installments: [] }

describe('receiveDraft', () => {
  it('começa com o que falta chegar e deixa de fora a linha já recebida', () => {
    const rows = buildReceiveRows(ORDER)
    expect(rows.map((row) => [row.orderLineId, row.quantity])).toEqual([
      ['l1', '2.0000'],
      ['l3', '1.5000'],
    ])
    expect(rows.every((row) => rowDivergence(row) === 'none')).toBe(true)
  })

  it('aponta diferença de quantidade e de preço', () => {
    const [row] = buildReceiveRows(ORDER)
    expect(rowDivergence({ ...row!, quantity: '1' })).toBe('quantity')
    expect(rowDivergence({ ...row!, unitPrice: '82' })).toBe('price')
    expect(rowDivergence({ ...row!, quantity: '1', unitPrice: '82' })).toBe('both')
    expect(rowDivergence({ ...row!, quantity: '' })).toBe('none')
  })

  it('a NF-e preenche as linhas casadas e zera as que não vieram na nota', () => {
    const preview = {
      lines: [
        { orderLineId: 'l1', quantity: '2', unitPrice: '79.5', batchCode: 'L9', expiresAt: '2026-12-10' },
        { orderLineId: null, quantity: '1', unitPrice: '5', batchCode: null, expiresAt: null },
      ],
    } as unknown as NfePreview
    const applied = applyNfePreview(buildReceiveRows(ORDER), preview)
    expect(applied.matched).toBe(1)
    expect(applied.unmatched).toBe(1)
    expect(applied.rows[0]).toMatchObject({
      quantity: '2',
      unitPrice: '79.5',
      batchCode: 'L9',
      expiresAt: '2026-12-10',
    })
    expect(applied.rows[1]!.quantity).toBe('')
  })

  it('só manda as linhas que chegaram, com a chave idempotente e os extras preenchidos', () => {
    const rows = buildReceiveRows(ORDER).map((row) => (row.orderLineId === 'l3' ? { ...row, quantity: '' } : row))
    const input = toReceiveInput({
      rows,
      idempotencyKey: 'k1',
      extras: { ...EXTRAS, freight: '12.5', installments: [{ dueDate: '2026-12-28', amount: '172.50' }] },
    })
    expect(input).toEqual({
      idempotencyKey: 'k1',
      freight: '12.5',
      installments: [{ dueDate: '2026-12-28', amount: '172.50' }],
      lines: [{ orderLineId: 'l1', quantity: '2.0000', unitPrice: '80.0000' }],
    })
    expect(
      toReceiveInput({ rows: rows.map((row) => ({ ...row, quantity: '' })), idempotencyKey: 'k', extras: EXTRAS }),
    ).toBeNull()
  })
})

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import {
  allocateExtras,
  allowedActions,
  buildInstallments,
  buildOrderMessage,
  buildSuggestion,
  canPerform,
  civilDateIn,
  computeTotals,
  createOrderSchema,
  divergenceOf,
  isOrderLate,
  landedUnitCost,
  packsFor,
  parsePaymentTerms,
  pendingQuantity,
  receiveSchema,
  requiresApproval,
  shortageOf,
  statusAfterReceipt,
  weightedAverageCost,
} from './index'

describe('totais e rateio', () => {
  it('linha fecha em centavos; desconto maior que tudo zera o total', () => {
    expect(
      computeTotals({
        lines: [
          { quantity: '3', unitPrice: '10.3333' },
          { quantity: '1.5', unitPrice: '2' },
        ],
        freight: '5',
        discount: '1.5',
      }),
    ).toEqual({ subtotal: '34.00', freight: '5.00', discount: '1.50', total: '37.50' })
    expect(computeTotals({ lines: [{ quantity: '1', unitPrice: '10' }], discount: '20' }).total).toBe('0.00')
  })

  it('rateio soma exatamente o líquido, pelo maior resto', () => {
    const shares = allocateExtras({ lineTotals: ['10.00', '10.00', '10.00'], freight: '1.00', discount: '0' })
    expect(shares).toEqual(['0.34', '0.33', '0.33'])
    const negative = allocateExtras({ lineTotals: ['30.00', '10.00'], freight: '0', discount: '2.00' })
    expect(negative).toEqual(['-1.50', '-0.50'])
    expect(allocateExtras({ lineTotals: ['0.00', '0.00'], freight: '0.01', discount: '0' })).toEqual(['0.01', '0.00'])
  })

  it('custo por unidade de estoque inclui o rateio e a conversão da embalagem', () => {
    // 2 caixas de 12 a R$ 24,00 = 48,00 + 2,40 de frete → 50,40 / 24 un = 2,10
    expect(landedUnitCost({ lineTotal: '48.00', allocated: '2.40', quantity: '2', unitsPerPurchase: '12' })).toBe(
      '2.1000',
    )
  })

  it('média ponderada pela quantidade', () => {
    expect(
      weightedAverageCost([
        { cost: '10', quantity: '1' },
        { cost: '20', quantity: '3' },
      ]),
    ).toBe('17.5000')
    expect(weightedAverageCost([])).toBeNull()
  })
})

describe('estados do pedido', () => {
  it('só edita no rascunho; cancela até o primeiro recebimento', () => {
    expect(canPerform('draft', 'edit')).toBe(true)
    expect(canPerform('approved', 'edit')).toBe(false)
    expect(canPerform('partially_received', 'cancel')).toBe(false)
    expect(allowedActions('partially_received')).toEqual(['receive', 'close'])
  })

  it('aprovação só acima do limite; sem limite nunca', () => {
    expect(requiresApproval({ totalCents: 100_01n, thresholdCents: 100_00n })).toBe(true)
    expect(requiresApproval({ totalCents: 100_00n, thresholdCents: 100_00n })).toBe(false)
    expect(requiresApproval({ totalCents: 1_000_000n, thresholdCents: null })).toBe(false)
  })

  it('atraso só em pedido aberto com previsão vencida', () => {
    expect(isOrderLate({ status: 'sent', expectedAt: '2026-11-27', today: '2026-11-28' })).toBe(true)
    expect(isOrderLate({ status: 'sent', expectedAt: '2026-11-28', today: '2026-11-28' })).toBe(false)
    expect(isOrderLate({ status: 'received', expectedAt: '2026-11-01', today: '2026-11-28' })).toBe(false)
  })

  it('recebimento parcial e completo', () => {
    expect(pendingQuantity({ quantity: '10', receivedQuantity: '4', canceledQuantity: '0' })).toBe('6.0000')
    expect(pendingQuantity({ quantity: '10', receivedQuantity: '12', canceledQuantity: '0' })).toBe('0.0000')
    expect(
      statusAfterReceipt([
        { quantity: '10', receivedQuantity: '10', canceledQuantity: '0' },
        { quantity: '5', receivedQuantity: '2', canceledQuantity: '0' },
      ]),
    ).toBe('partially_received')
    expect(statusAfterReceipt([{ quantity: '5', receivedQuantity: '2', canceledQuantity: '3' }])).toBe('received')
  })

  it('divergência de quantidade (veio mais que o pendente) e de preço', () => {
    expect(
      divergenceOf({ pendingQuantity: '5', receivedQuantity: '6', orderedPrice: '10', receivedPrice: '10.00' }),
    ).toBe('quantity')
    expect(
      divergenceOf({ pendingQuantity: '5', receivedQuantity: '5', orderedPrice: '10', receivedPrice: '10.05' }),
    ).toBe('price')
    expect(
      divergenceOf({
        pendingQuantity: '5',
        receivedQuantity: '5',
        orderedPrice: '10',
        receivedPrice: '10.05',
        priceToleranceCents: 5n,
      }),
    ).toBe('none')
  })
})

describe('sugestão de pedido', () => {
  it('falta considera necessidade, mínimo, saldo negativo e o que está a caminho', () => {
    expect(
      shortageOf({
        itemRef: 'a',
        itemName: 'A',
        stockUnit: 'kg',
        neededQuantity: '10',
        onHandQuantity: '4',
        minimumQuantity: '8',
        incomingQuantity: '1',
      }),
    ).toBe('5.0000')
    expect(
      shortageOf({
        itemRef: 'a',
        itemName: 'A',
        stockUnit: 'kg',
        neededQuantity: '0',
        onHandQuantity: '-3',
        minimumQuantity: '2',
        incomingQuantity: '0',
      }),
    ).toBe('2.0000')
    expect(packsFor('25', '12')).toBe('3.0000')
  })

  it('agrupa pelo fornecedor preferido e avisa pedido mínimo', () => {
    const groups = buildSuggestion({
      demand: [
        {
          itemRef: 'farinha',
          itemName: 'Farinha',
          stockUnit: 'kg',
          neededQuantity: '30',
          onHandQuantity: '5',
          minimumQuantity: null,
        },
        {
          itemRef: 'sal',
          itemName: 'Sal',
          stockUnit: 'kg',
          neededQuantity: '1',
          onHandQuantity: '2',
          minimumQuantity: null,
        },
        {
          itemRef: 'ovo',
          itemName: 'Ovo',
          stockUnit: 'un',
          neededQuantity: '24',
          onHandQuantity: '0',
          minimumQuantity: null,
        },
      ],
      incoming: new Map([['farinha', '0']]),
      supplierItems: [
        {
          id: 'i1',
          supplierId: 's1',
          itemRef: 'farinha',
          purchaseUnit: 'saco',
          unitsPerPurchase: '25',
          lastPrice: '80',
          priority: 0,
          isActive: true,
        },
        {
          id: 'i2',
          supplierId: 's2',
          itemRef: 'farinha',
          purchaseUnit: 'kg',
          unitsPerPurchase: '1',
          lastPrice: '4',
          priority: 5,
          isActive: true,
        },
      ],
      suppliers: new Map([
        ['s1', { id: 's1', name: 'Moinho', minimumOrderAmount: '200', isActive: true }],
        ['s2', { id: 's2', name: 'Atacado', minimumOrderAmount: null, isActive: true }],
      ]),
    })
    expect(groups).toHaveLength(2)
    expect(groups[0]?.supplierName).toBe('Moinho')
    expect(groups[0]?.lines[0]?.suggestedQuantity).toBe('1.0000')
    expect(groups[0]?.estimatedTotal).toBe('80.00')
    expect(groups[0]?.belowMinimumOrder).toBe(true)
    expect(groups[1]?.supplierId).toBeNull()
    expect(groups[1]?.lines[0]?.itemRef).toBe('ovo')
  })
})

describe('parcelas', () => {
  it('30/60/90 com o resto do centavo na primeira', () => {
    expect(buildInstallments({ total: '100.00', termDays: [30, 60, 90], baseDate: '2026-11-28' })).toEqual([
      { number: 1, dueDate: '2026-12-28', amount: '33.34' },
      { number: 2, dueDate: '2027-01-27', amount: '33.33' },
      { number: 3, dueDate: '2027-02-26', amount: '33.33' },
    ])
    expect(buildInstallments({ total: '50', termDays: [], baseDate: '2026-11-28' })).toEqual([
      { number: 1, dueDate: '2026-11-28', amount: '50.00' },
    ])
  })

  it('lê a condição digitada', () => {
    expect(parsePaymentTerms('30/60/90')).toEqual([30, 60, 90])
    expect(parsePaymentTerms('à vista')).toEqual([0])
    expect(parsePaymentTerms('trinta')).toBeNull()
    expect(civilDateIn(new Date('2026-11-29T01:30:00Z'), 'America/Sao_Paulo')).toBe('2026-11-28')
  })
})

describe('schemas', () => {
  it('linha livre precisa de nome e unidade; com item do fornecedor não', () => {
    const base = { supplierId: '11111111-1111-4111-8111-111111111111' }
    expect(createOrderSchema.safeParse({ ...base, lines: [{ quantity: '1' }] }).success).toBe(false)
    expect(
      createOrderSchema.safeParse({ ...base, lines: [{ quantity: '1', itemName: 'Detergente', purchaseUnit: 'cx' }] })
        .success,
    ).toBe(true)
    expect(
      createOrderSchema.safeParse({ ...base, lines: [{ quantity: '1', supplierItemId: base.supplierId }] }).success,
    ).toBe(true)
  })

  it('chave da nota aceita máscara e exige 44 dígitos', () => {
    const line = { itemName: 'X', purchaseUnit: 'un', quantity: '1' }
    const key = '3526 1112 3456 7800 0190 5500 1000 0012 3410 0012 3456'
    const parsed = receiveSchema.parse({ invoiceKey: key, lines: [line] })
    expect(parsed.invoiceKey).toHaveLength(44)
    expect(receiveSchema.safeParse({ invoiceKey: '123', lines: [line] }).success).toBe(false)
  })
})

describe('texto do pedido', () => {
  it('sem preço por padrão', () => {
    const text = buildOrderMessage({
      companyName: 'Restaurante',
      number: 12,
      supplierName: 'Moinho',
      expectedAt: '2026-12-02',
      paymentTermDays: [30],
      notes: 'Entregar pela manhã',
      total: '160.00',
      lines: [
        { itemName: 'Farinha', supplierSku: 'F25', quantity: '2.0000', purchaseUnit: 'saco', unitPrice: '80.0000' },
      ],
    })
    expect(text).toContain('*Pedido de compra nº 12*')
    expect(text).toContain('• 2 saco — Farinha (cód. F25)')
    expect(text).toContain('Entrega: 02/12/2026')
    expect(text).not.toContain('R$')
  })
})

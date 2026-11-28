/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import {
  createSupplierSchema,
  lossReportQuerySchema,
  receiveBatchSchema,
  type BatchesWrittenOffEvent,
} from '@adatechnology/stock-contracts'

import { buildTestModule } from '../testing/buildTestModule'

const COMPANY = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const FLOUR = '33333333-3333-4333-8333-333333333333'
const MILK = '44444444-4444-4444-8444-444444444444'
const NOW = new Date('2026-03-10T12:00:00.000Z')

function setup(params: Parameters<typeof buildTestModule>[0] = {}) {
  let now = NOW
  const built = buildTestModule({ now: () => now, ...params })
  built.catalog.ingredients.set(FLOUR, { id: FLOUR, companyId: COMPANY, name: 'Farinha', unit: 'kg' })
  // Custo de referência do insumo: vale quando a perda não tem lote com custo.
  built.catalog.ingredients.set(MILK, { id: MILK, companyId: COMPANY, name: 'Leite', unit: 'l', costPerUnit: '5.0000' })
  const { useCases } = built.module
  const receive = (input: Record<string, unknown>) =>
    useCases.receiveBatch.execute({
      companyId: COMPANY,
      actorId: 'u1',
      input: receiveBatchSchema.parse({ batchCode: 'L', ...input }),
    })
  const report = (query: Record<string, unknown> = {}) =>
    useCases.getLossReport.execute({ companyId: COMPANY, query: lossReportQuerySchema.parse(query) })
  return { ...built, useCases, receive, report, setNow: (value: Date) => (now = value) }
}

describe('categoria e relatório de perdas', () => {
  it('perda sem categoria é `other`; valor pelo custo do lote, senão pelo do insumo, senão sem custo', async () => {
    const { useCases, receive, report, persistence } = setup()
    await receive({ ingredientId: FLOUR, quantity: '10', costPerUnit: '4.5' })
    await receive({ ingredientId: MILK, quantity: '4' })
    await useCases.recordLoss.execute({
      companyId: COMPANY,
      input: { ingredientId: FLOUR, quantity: '2', reason: 'Caiu', category: 'damaged' },
    })
    await useCases.recordLoss.execute({
      companyId: COMPANY,
      input: { ingredientId: MILK, quantity: '1', reason: 'Azedou' },
    })
    // Perda além dos lotes: sai sem lote e sem custo de referência (farinha não tem `costPerUnit`).
    await useCases.recordLoss.execute({
      companyId: COMPANY,
      input: { ingredientId: FLOUR, quantity: '9', reason: 'Sumiu', category: 'theft' },
    })

    const movements = persistence.state().movements.filter((movement) => movement.kind === 'loss')
    expect(movements.map((movement) => movement.category)).toEqual(['damaged', 'other', 'theft', 'theft'])

    const result = await report()
    expect(result.totals.byCategory).toEqual([
      { category: 'theft', valueCents: 3600, movementCount: 2 },
      { category: 'damaged', valueCents: 900, movementCount: 1 },
      { category: 'other', valueCents: 500, movementCount: 1 },
    ])
    // 8 kg do lote a R$ 4,50 = R$ 36; 1 kg sem lote e sem custo.
    expect(result.rows[0]).toMatchObject({
      ingredientName: 'Farinha',
      category: 'theft',
      quantity: '9.0000',
      valueCents: 3600,
      unvaluedMovementCount: 1,
    })
    expect(result.totals).toMatchObject({ valueCents: 5000, movementCount: 4, unvaluedMovementCount: 1 })
    expect(result.series).toHaveLength(31)
    expect(result.series.at(-1)).toEqual({ bucket: '2026-03-10', valueCents: 5000, movementCount: 4 })
  })

  it('diferença de inventário entra como `count_difference`, líquida (sobra reduz)', async () => {
    const { useCases, receive, report } = setup()
    await receive({ ingredientId: FLOUR, quantity: '10', costPerUnit: '2' })
    await receive({ ingredientId: MILK, quantity: '2' })
    const inventory = await useCases.openInventory.execute({ companyId: COMPANY, input: { note: '' } })
    await useCases.recordCounts.execute({
      companyId: COMPANY,
      id: inventory.id,
      input: {
        counts: [
          { ingredientId: FLOUR, countedQuantity: '7' },
          { ingredientId: MILK, countedQuantity: '3' },
        ],
      },
    })
    await useCases.applyInventory.execute({ companyId: COMPANY, id: inventory.id })
    const result = await report({ category: 'count_difference', sort: 'ingredient', order: 'asc' })
    expect(result.rows.map((row) => [row.ingredientName, row.quantity, row.valueCents])).toEqual([
      ['Farinha', '3.0000', 600],
      // Sobrou 1 l: entrada sem lote, valor do insumo (R$ 5), negativo.
      ['Leite', '-1.0000', -500],
    ])
    // Ajuste manual comum não é perda.
    await useCases.adjustStock.execute({
      companyId: COMPANY,
      input: { ingredientId: FLOUR, direction: 'decrease', quantity: '1', reason: 'r' },
    })
    expect((await report()).totals.movementCount).toBe(2)
  })

  it('série semanal no fuso pedido, filtro por insumo, paginação e período longo recusado', async () => {
    const { useCases, receive, report, setNow } = setup()
    await receive({ ingredientId: FLOUR, quantity: '10', costPerUnit: '1' })
    setNow(new Date('2026-03-02T02:00:00Z')) // ainda domingo 1º em São Paulo
    await useCases.recordLoss.execute({
      companyId: COMPANY,
      input: { ingredientId: FLOUR, quantity: '1', reason: 'r' },
    })
    setNow(NOW)
    await useCases.recordLoss.execute({ companyId: COMPANY, input: { ingredientId: MILK, quantity: '1', reason: 'r' } })
    const weekly = await report({
      from: '2026-02-23T03:00:00Z',
      to: '2026-03-11T03:00:00Z',
      bucket: 'week',
      timeZone: 'America/Sao_Paulo',
    })
    expect(weekly.series).toEqual([
      { bucket: '2026-02-23', valueCents: 100, movementCount: 1 },
      { bucket: '2026-03-02', valueCents: 0, movementCount: 0 },
      { bucket: '2026-03-09', valueCents: 500, movementCount: 1 },
    ])
    expect((await report({ ingredientId: MILK })).rows.map((row) => row.ingredientId)).toEqual([MILK])
    const paged = await report({ pageSize: 1, page: 2 })
    expect(paged.pagination).toEqual({ total: 2, page: 2, pageSize: 1, totalPages: 2 })
    expect(paged.rows.map((row) => row.ingredientName)).toEqual(['Farinha'])
    expect(paged.totals.valueCents).toBe(600)
    await expect(report({ from: '2025-01-01T00:00:00Z', to: '2026-03-01T00:00:00Z' })).rejects.toMatchObject({
      code: 'STOCK_REPORT_RANGE_TOO_LONG',
    })
  })
})

describe('baixa de lote vencido', () => {
  it('baixa o saldo inteiro como `expired`, uma vez só, e avisa', async () => {
    const events: BatchesWrittenOffEvent[] = []
    const { useCases, receive, report, persistence } = setup({
      hooks: { onBatchesWrittenOff: (event) => void events.push(event) },
    })
    await receive({
      ingredientId: FLOUR,
      quantity: '3',
      costPerUnit: '2',
      expiresAt: '2026-03-01T00:00:00Z',
      batchCode: 'OLD',
    })
    await receive({ ingredientId: FLOUR, quantity: '5', expiresAt: '2026-04-01T00:00:00Z', batchCode: 'NEW' })

    const first = await useCases.writeOffExpiredBatches.execute({ companyId: COMPANY, actorId: 'u1', input: {} })
    expect(first).toMatchObject({ alreadyWrittenOff: 0, hasMore: false })
    expect(first.writtenOff).toEqual([
      expect.objectContaining({ batchCode: 'OLD', quantity: '3.0000', valueCents: 600, valuationSource: 'batch' }),
    ])
    const [old] = [...persistence.state().batches.values()].filter((batch) => batch.batchCode === 'OLD')
    expect(old).toMatchObject({ remainingQuantity: '0.0000' })
    expect(old?.writtenOffAt).toEqual(NOW)

    const again = await useCases.writeOffExpiredBatches.execute({ companyId: COMPANY, input: { batchId: old!.id } })
    expect(again).toMatchObject({ writtenOff: [], alreadyWrittenOff: 1 })
    expect((await useCases.getLevel.execute({ companyId: COMPANY, ingredientId: FLOUR })).quantity).toBe('5.0000')
    expect((await report({ category: 'expired' })).totals.valueCents).toBe(600)
    expect(events).toEqual([expect.objectContaining({ companyId: COMPANY, actorId: 'u1', automatic: false })])
  })

  it('lote que ainda vale é recusado; de outra empresa é 404', async () => {
    const { useCases, receive, persistence } = setup()
    await receive({ ingredientId: FLOUR, quantity: '1', expiresAt: '2026-04-01T00:00:00Z' })
    const [batch] = [...persistence.state().batches.values()]
    await expect(
      useCases.writeOffExpiredBatches.execute({ companyId: COMPANY, input: { batchId: batch!.id } }),
    ).rejects.toMatchObject({ code: 'STOCK_BATCH_NOT_EXPIRED' })
    await expect(
      useCases.writeOffExpiredBatches.execute({ companyId: OTHER, input: { batchId: batch!.id } }),
    ).rejects.toMatchObject({ code: 'STOCK_BATCH_NOT_FOUND' })
  })

  it('modo automático: o job baixa o vencido e avisa só o que vai vencer', async () => {
    const expiring: number[] = []
    const written: BatchesWrittenOffEvent[] = []
    const { useCases, receive } = setup({
      config: { autoWriteOffExpired: (companyId) => companyId === COMPANY },
      hooks: {
        onBatchesExpiring: ({ batches }) => void expiring.push(batches.length),
        onBatchesWrittenOff: (event) => void written.push(event),
      },
    })
    await receive({ ingredientId: FLOUR, quantity: '1', expiresAt: '2026-03-09T00:00:00Z' })
    await receive({ ingredientId: FLOUR, quantity: '1', expiresAt: '2026-03-12T00:00:00Z' })
    expect(await useCases.scanExpiringBatches.execute({ withinDays: 7 })).toEqual({
      companies: 1,
      batches: 1,
      writtenOff: 1,
    })
    expect(expiring).toEqual([1])
    expect(written).toEqual([expect.objectContaining({ automatic: true })])
    expect(written[0]).not.toHaveProperty('actorId')
    expect(await useCases.scanExpiringBatches.execute({ withinDays: 7 })).toMatchObject({ writtenOff: 0 })
  })
})

describe('fornecedores', () => {
  const create = (setupResult: ReturnType<typeof setup>, input: Record<string, unknown>, companyId = COMPANY) =>
    setupResult.useCases.createSupplier.execute({ companyId, input: createSupplierSchema.parse(input) })

  it('cadastro, documento único por empresa, busca, alteração parcial e exclusão protegida', async () => {
    const built = setup()
    const { useCases } = built
    const supplier = await create(built, { name: 'Moinho Exemplo', document: '12.345.678/0001-95' })
    await expect(create(built, { name: 'Outro', document: '12345678000195' })).rejects.toMatchObject({
      code: 'STOCK_SUPPLIER_DOCUMENT_TAKEN',
    })
    await create(built, { name: 'Mesmo documento, outra empresa', document: '12345678000195' }, OTHER)
    await create(built, { name: 'Laticínio Exemplo' })

    const found = await useCases.listSuppliers.execute({
      companyId: COMPANY,
      query: { page: 1, pageSize: 20, search: 'moinho', sort: 'name', order: 'asc' },
    })
    expect(found.data.map((row) => row.name)).toEqual(['Moinho Exemplo'])
    const updated = await useCases.updateSupplier.execute({
      companyId: COMPANY,
      id: supplier.id,
      input: { isActive: false },
    })
    expect(updated).toMatchObject({ isActive: false, document: '12345678000195', name: 'Moinho Exemplo' })
    await expect(useCases.getSupplier.execute({ companyId: OTHER, id: supplier.id })).rejects.toMatchObject({
      code: 'STOCK_SUPPLIER_NOT_FOUND',
    })

    await built.receive({ ingredientId: FLOUR, quantity: '1', supplierId: supplier.id })
    await expect(useCases.deleteSupplier.execute({ companyId: COMPANY, id: supplier.id })).rejects.toMatchObject({
      code: 'STOCK_SUPPLIER_IN_USE',
    })
  })

  it('entrada com fornecedor de outra empresa é 404 e nada entra', async () => {
    const built = setup()
    const foreign = await create(built, { name: 'Alheio' }, OTHER)
    await expect(built.receive({ ingredientId: FLOUR, quantity: '1', supplierId: foreign.id })).rejects.toMatchObject({
      code: 'STOCK_SUPPLIER_NOT_FOUND',
    })
    expect(built.persistence.state().batches.size).toBe(0)
  })

  it('preferidos do insumo com o último preço pago, convertido para a unidade do insumo', async () => {
    const built = setup()
    const { useCases, receive } = built
    const mill = await create(built, { name: 'Moinho' })
    const backup = await create(built, { name: 'Atacado' })
    await useCases.setIngredientSupplier.execute({
      companyId: COMPANY,
      ingredientId: FLOUR,
      supplierId: backup.id,
      input: { supplierSku: null, packSize: '25.0000', packUnit: 'kg', lastPrice: '120.0000', priority: 1 },
    })
    const links = await useCases.setIngredientSupplier.execute({
      companyId: COMPANY,
      ingredientId: FLOUR,
      supplierId: mill.id,
      input: { supplierSku: 'FAR-1', priority: 0 },
    })
    expect(links.map((link) => link.supplierName)).toEqual(['Moinho', 'Atacado'])

    built.setNow(new Date('2026-03-01T12:00:00Z'))
    await receive({ ingredientId: FLOUR, quantity: '1000', unit: 'g', costPerUnit: '0.004', supplierId: mill.id })
    built.setNow(NOW)
    await receive({ ingredientId: FLOUR, quantity: '5', costPerUnit: '4.2', supplierId: mill.id })
    await receive({ ingredientId: FLOUR, quantity: '5', supplierId: backup.id })

    const [first] = await useCases.listIngredientSuppliers.execute({ companyId: COMPANY, ingredientId: FLOUR })
    expect(first?.lastPurchase).toMatchObject({ supplierName: 'Moinho', costPerUnit: '4.2000', unit: 'kg' })
    const all = await useCases.listLastPurchases.execute({ companyId: COMPANY, query: { page: 1, pageSize: 10 } })
    // Lote sem custo não conta como compra com preço.
    expect(all.data.map((row) => row.supplierId)).toEqual([mill.id])

    await useCases.removeIngredientSupplier.execute({ companyId: COMPANY, ingredientId: FLOUR, supplierId: backup.id })
    await expect(
      useCases.removeIngredientSupplier.execute({ companyId: COMPANY, ingredientId: FLOUR, supplierId: backup.id }),
    ).rejects.toMatchObject({ code: 'STOCK_SUPPLIER_NOT_FOUND' })
  })
})

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Plugues com Compras (0.3): entrada idempotente por `sourceKey`, "a caminho"/"previsto" nos níveis e fornecedores
 * vindos de um diretório (mesmo id, cadastro local só leitura).
 */

import { describe, expect, it } from 'bun:test'
import { receiveBatchSchema, type DirectorySupplier } from '@adatechnology/stock-contracts'

import { buildTestModule } from '../testing/buildTestModule'

const COMPANY = '11111111-1111-4111-8111-111111111111'
const FLOUR = '33333333-3333-4333-8333-333333333333'
const SUPPLIER = '44444444-4444-4444-8444-444444444444'

function setup(options: Parameters<typeof buildTestModule>[0] = {}) {
  const built = buildTestModule(options)
  built.catalog.ingredients.set(FLOUR, { id: FLOUR, companyId: COMPANY, name: 'Farinha', unit: 'kg' })
  return built
}

describe('entrada idempotente por sourceKey', () => {
  it('a mesma chave não dá entrada duas vezes, nem em paralelo', async () => {
    const { module } = setup()
    const input = receiveBatchSchema.parse({
      ingredientId: FLOUR,
      quantity: '25',
      batchCode: 'L1',
      sourceKey: 'purchase-receipt:r1:l1',
    })
    await Promise.all([
      module.useCases.receiveBatch.execute({ companyId: COMPANY, input }),
      module.useCases.receiveBatch.execute({ companyId: COMPANY, input }),
    ])
    const level = await module.useCases.receiveBatch.execute({ companyId: COMPANY, input })
    expect(level.quantity).toBe('25.0000')
    const other = await module.useCases.receiveBatch.execute({
      companyId: COMPANY,
      input: { ...input, sourceKey: 'purchase-receipt:r1:l2' },
    })
    expect(other.quantity).toBe('50.0000')
  })
})

describe('a caminho nos níveis', () => {
  it('soma o pedido convertido para a unidade do insumo; porta com erro não derruba a leitura', async () => {
    let fail = false
    const { module } = setup({
      incoming: {
        async getIncoming({ ingredientIds }) {
          if (fail) throw new Error('compras fora do ar')
          return ingredientIds.map((ingredientId) => ({
            ingredientId,
            quantity: '5000',
            unit: 'g' as const,
            nextExpectedAt: '2026-03-12',
          }))
        },
      },
    })
    await module.useCases.receiveBatch.execute({
      companyId: COMPANY,
      input: receiveBatchSchema.parse({ ingredientId: FLOUR, quantity: '2', batchCode: 'L1' }),
    })
    const level = await module.useCases.getLevel.execute({ companyId: COMPANY, ingredientId: FLOUR })
    expect(level).toMatchObject({
      incomingQuantity: '5.0000',
      projectedQuantity: '7.0000',
      nextExpectedAt: '2026-03-12',
    })
    fail = true
    const plain = await module.useCases.listLevels.execute({ companyId: COMPANY, query: { page: 1, pageSize: 20 } })
    expect(plain.data[0]?.incomingQuantity).toBeUndefined()
  })
})

describe('fornecedores de Compras', () => {
  const directory: DirectorySupplier[] = [
    {
      id: SUPPLIER,
      name: 'Moinho',
      document: '12345678000190',
      contactName: null,
      email: null,
      phone: null,
      isActive: true,
    },
  ]

  it('entrada com fornecedor do diretório espelha o mesmo id; cadastro local recusa escrita', async () => {
    const { module } = setup({
      supplierDirectory: {
        findSuppliers: async ({ ids }) => directory.filter((supplier) => ids.includes(supplier.id)),
        listSuppliers: async () => ({ rows: directory, total: directory.length }),
      },
    })
    await module.useCases.receiveBatch.execute({
      companyId: COMPANY,
      input: receiveBatchSchema.parse({ ingredientId: FLOUR, quantity: '1', batchCode: 'L1', supplierId: SUPPLIER }),
    })
    const supplier = await module.useCases.getSupplier.execute({ companyId: COMPANY, id: SUPPLIER })
    expect(supplier).toMatchObject({ id: SUPPLIER, name: 'Moinho' })
    await expect(
      module.useCases.receiveBatch.execute({
        companyId: COMPANY,
        input: receiveBatchSchema.parse({
          ingredientId: FLOUR,
          quantity: '1',
          batchCode: 'L2',
          supplierId: '55555555-5555-4555-8555-555555555555',
        }),
      }),
    ).rejects.toMatchObject({ code: 'STOCK_SUPPLIER_NOT_FOUND' })
    await expect(
      module.useCases.createSupplier.execute({
        companyId: COMPANY,
        input: { name: 'X', document: null, contactName: null, email: null, phone: null, notes: '', isActive: true },
      }),
    ).rejects.toMatchObject({ code: 'STOCK_SUPPLIERS_MANAGED_EXTERNALLY', statusCode: 409 })
    const list = await module.useCases.listSuppliers.execute({
      companyId: COMPANY,
      query: { page: 1, pageSize: 20, sort: 'name', order: 'asc' },
    })
    expect(list.data.map((row) => row.id)).toEqual([SUPPLIER])
  })
})

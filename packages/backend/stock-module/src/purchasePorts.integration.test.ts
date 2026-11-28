/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Plugues com Compras (0.3) contra Postgres real: `sourceKey` pela PK de `deductions` sob concorrência e espelho de
 * fornecedor (mesmo id, documento repetido vira `null`, id de outra empresa nunca é sobrescrito).
 */

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { SQL } from 'bun'
import { createSupplierSchema, receiveBatchSchema, type StockIngredient } from '@adatechnology/stock-contracts'
import { drizzle } from 'drizzle-orm/bun-sql'
import { migrate } from 'drizzle-orm/bun-sql/migrator'

import type { StockDatabase } from './database.types'
import { runStockMigrations } from './runMigrations'
import { createStockModule } from './StockModule'

const databaseUrl = process.env.DRIZZLE_TEST_DATABASE_URL ?? process.env.DATABASE_URL
const describeWithDatabase = databaseUrl === undefined ? describe.skip : describe

describeWithDatabase('stock-module 0.3 com Compras (integração Postgres real)', () => {
  let sql: SQL
  let db: StockDatabase
  const companyId = crypto.randomUUID()
  const otherCompany = crypto.randomUUID()
  const flour: StockIngredient = { id: crypto.randomUUID(), name: 'Farinha', unit: 'kg' }
  const directorySupplier = {
    id: crypto.randomUUID(),
    name: 'Moinho de Compras',
    document: `9${Date.now()}`.slice(0, 14),
    contactName: null,
    email: null,
    phone: null,
    isActive: true,
  }
  const catalog = {
    findIngredients: async ({ companyId: requested }: { companyId: string }) =>
      requested === companyId ? [flour] : [],
  }

  beforeAll(async () => {
    sql = new SQL(databaseUrl!)
    db = drizzle({ client: sql }) as unknown as StockDatabase
    await runStockMigrations({ db, migrate: async (target, config) => migrate(target as never, config) })
  })

  afterAll(async () => {
    await sql.close()
  })

  test('sourceKey: 4 entradas iguais em paralelo dão uma só', async () => {
    const module = createStockModule({ db, providers: { catalog } })
    const input = receiveBatchSchema.parse({
      ingredientId: flour.id,
      quantity: '10',
      batchCode: 'L1',
      sourceKey: `purchase-receipt:${crypto.randomUUID()}:1`,
    })
    await Promise.all(Array.from({ length: 4 }, () => module.useCases.receiveBatch.execute({ companyId, input })))
    const level = await module.useCases.getLevel.execute({ companyId, ingredientId: flour.id })
    expect(level.quantity).toBe('10.0000')
  })

  test('espelho do diretório: mesmo id, documento já usado localmente vira null', async () => {
    const local = createStockModule({ db, providers: { catalog } })
    await local.useCases.createSupplier.execute({
      companyId,
      input: createSupplierSchema.parse({ name: 'Antigo', document: directorySupplier.document }),
    })
    const withDirectory = createStockModule({
      db,
      providers: {
        catalog,
        supplierDirectory: {
          findSuppliers: async ({ companyId: requested, ids }) =>
            requested === companyId && ids.includes(directorySupplier.id) ? [directorySupplier] : [],
        },
      },
    })
    await withDirectory.useCases.receiveBatch.execute({
      companyId,
      input: receiveBatchSchema.parse({
        ingredientId: flour.id,
        quantity: '1',
        batchCode: 'L2',
        supplierId: directorySupplier.id,
      }),
    })
    const mirrored = await local.useCases.getSupplier.execute({ companyId, id: directorySupplier.id })
    expect(mirrored).toMatchObject({ name: 'Moinho de Compras', document: null })
    const purchases = await local.useCases.listLastPurchases.execute({
      companyId,
      query: { page: 1, pageSize: 10, supplierId: directorySupplier.id },
    })
    expect(purchases.pagination.total).toBe(0)

    // Outra empresa com o mesmo id no diretório não toma o fornecedor.
    const intruder = createStockModule({
      db,
      providers: {
        catalog: { findIngredients: async () => [flour] },
        supplierDirectory: { findSuppliers: async () => [{ ...directorySupplier, name: 'Invasor' }] },
      },
    })
    await expect(
      intruder.useCases.receiveBatch.execute({
        companyId: otherCompany,
        input: receiveBatchSchema.parse({
          ingredientId: flour.id,
          quantity: '1',
          batchCode: 'L3',
          supplierId: directorySupplier.id,
        }),
      }),
    ).rejects.toThrow()
    expect((await local.useCases.getSupplier.execute({ companyId, id: directorySupplier.id })).name).toBe(
      'Moinho de Compras',
    )
  })
})

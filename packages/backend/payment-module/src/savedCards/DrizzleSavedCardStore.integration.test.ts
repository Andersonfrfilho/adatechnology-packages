/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Os mesmos cenários contra Postgres de verdade. Pula sem `PAYMENT_TEST_DATABASE_URL`.
 */

import { afterAll, beforeAll, beforeEach, describe } from 'bun:test'

import { registerSavedCardScenarios } from './savedCardsScenarios'

const DATABASE_URL = process.env['PAYMENT_TEST_DATABASE_URL']
const suite = DATABASE_URL ? describe : describe.skip

suite('SavedCardsModule (Postgres)', () => {
  let pool: import('pg').Pool
  let store: import('./DrizzleSavedCardStore').DrizzleSavedCardStore

  beforeAll(async () => {
    const { Pool } = await import('pg')
    const { drizzle } = await import('drizzle-orm/node-postgres')
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const { paymentMigrationsFolder } = await import('../runMigrations')
    const { DrizzleSavedCardStore } = await import('./DrizzleSavedCardStore')
    pool = new Pool({ connectionString: DATABASE_URL, max: 4 })
    await pool.query('drop schema if exists payment cascade')
    const journal = JSON.parse(readFileSync(join(paymentMigrationsFolder(), 'meta', '_journal.json'), 'utf8')) as {
      entries: { tag: string }[]
    }
    for (let round = 0; round < 2; round += 1) {
      for (const { tag } of journal.entries) {
        const migration = readFileSync(join(paymentMigrationsFolder(), `${tag}.sql`), 'utf8')
        for (const statement of migration.split('--> statement-breakpoint')) await pool.query(statement)
      }
    }
    store = new DrizzleSavedCardStore(drizzle({ client: pool }))
  })

  beforeEach(async () => {
    await pool.query('truncate payment.saved_cards')
  })

  afterAll(async () => {
    await pool?.end()
  })

  registerSavedCardScenarios(() => store)
})

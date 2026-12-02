/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Os cenários de cobrança contra Postgres de verdade: advisory lock, linhas travadas, transações.
 * Pula sem `PAYMENT_TEST_DATABASE_URL`.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'

import { buildScenarioContext, registerChargeScenarios } from './chargeScenarios'
import type { ScenarioContext } from './chargeScenarios'

const DATABASE_URL = process.env['PAYMENT_TEST_DATABASE_URL']
const suite = DATABASE_URL ? describe : describe.skip

suite('ChargeModule (Postgres)', () => {
  let pool: import('pg').Pool
  let store: import('./DrizzleChargeStore').DrizzleChargeStore

  beforeAll(async () => {
    const { Pool } = await import('pg')
    const { drizzle } = await import('drizzle-orm/node-postgres')
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const { paymentMigrationsFolder } = await import('../runMigrations')
    const { DrizzleChargeStore } = await import('./DrizzleChargeStore')

    pool = new Pool({ connectionString: DATABASE_URL, max: 12 })
    await pool.query('drop schema if exists payment cascade')
    const journal = JSON.parse(readFileSync(join(paymentMigrationsFolder(), 'meta', '_journal.json'), 'utf8')) as {
      entries: { tag: string }[]
    }
    // Duas vezes: o SQL é convergente.
    for (let round = 0; round < 2; round += 1) {
      for (const { tag } of journal.entries) {
        const migration = readFileSync(join(paymentMigrationsFolder(), `${tag}.sql`), 'utf8')
        for (const statement of migration.split('--> statement-breakpoint')) await pool.query(statement)
      }
    }
    store = new DrizzleChargeStore(drizzle({ client: pool }))
  })

  beforeEach(async () => {
    await pool.query('truncate payment.payment_webhook_events, payment.charge_refunds, payment.charges cascade')
  })

  afterAll(async () => {
    await pool?.end()
  })

  registerChargeScenarios(async (options): Promise<ScenarioContext> => buildScenarioContext({ store, ...options }))

  it('chaves diferentes não se bloqueiam e 30 criações concorrentes não esgotam o pool', async () => {
    const context = buildScenarioContext({ store })
    const results = await Promise.all(
      Array.from({ length: 30 }, (_, index) =>
        context.module.useCases
          .createCharge({
            provider: 'fake',
            kind: 'pix',
            amount: { cents: 1000, currency: 'BRL' },
            reference: `order:${index % 3}`,
            purpose: 'order',
            description: 'x',
            idempotencyKey: `k-${index % 10}`,
            expiresAt: new Date(Date.now() + 60_000),
          })
          .catch(() => undefined),
      ),
    )
    expect(results.filter(Boolean).length).toBeGreaterThan(0)
    expect(context.provider.calls.createCharge.length).toBeLessThanOrEqual(10)
    const { rows } = await pool.query('select count(*)::int as n from payment.charges')
    expect(rows[0].n).toBe(context.provider.calls.createCharge.length)
  })
})

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Os cenários de cobrança contra Postgres de verdade: advisory lock, linhas travadas, transações.
 * Pula sem `PAYMENT_TEST_DATABASE_URL`.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'bun:test'

import { buildScenarioContext, registerChargeScenarios, registerHardeningScenarios } from './chargeScenarios'
import type { ScenarioContext } from './chargeScenarios'

const DATABASE_URL = process.env['PAYMENT_TEST_DATABASE_URL']
const suite = DATABASE_URL ? describe : describe.skip

suite('ChargeModule (Postgres)', () => {
  let pool: import('pg').Pool
  let store: import('./DrizzleChargeStore').DrizzleChargeStore
  let tightStore: import('./DrizzleChargeStore').DrizzleChargeStore
  let db: ReturnType<typeof import('drizzle-orm/node-postgres').drizzle>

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
    db = drizzle({ client: pool })
    store = new DrizzleChargeStore(db)
    tightStore = new DrizzleChargeStore(db, { maxConcurrentLocks: 2, lockTimeoutMs: 5000 })
  })

  beforeEach(async () => {
    await pool.query('truncate payment.payment_webhook_events, payment.charge_refunds, payment.charges cascade')
  })

  afterAll(async () => {
    await pool?.end()
  })

  registerChargeScenarios(async (options): Promise<ScenarioContext> => buildScenarioContext({ store, ...options }))
  // Duas trancas por faixa: um gancho que chama o módulo de volta travava aqui antes da correção.
  registerHardeningScenarios(async (options): Promise<ScenarioContext> =>
    buildScenarioContext({ store: tightStore, ...options }),
  )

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

  it('webhook não espera atrás de chamada lenta ao provedor (faixas separadas)', async () => {
    const { DrizzleChargeStore } = await import('./DrizzleChargeStore')
    const single = new DrizzleChargeStore(db, { maxConcurrentLocks: 1, lockTimeoutMs: 2000 })
    let release: () => void = () => undefined
    const slow = single.serialize('charge:slow', () => new Promise<void>((resolve) => (release = resolve)))
    expect(await single.serialize('webhook-event:fast', async () => 'ok')).toBe('ok')
    release()
    await slow
  })

  it('o lock do banco tem prazo (lock_timeout) quando outra sessão segura a chave', async () => {
    const { DrizzleChargeStore } = await import('./DrizzleChargeStore')
    const impatient = new DrizzleChargeStore(db, { lockTimeoutMs: 300 })
    const holder = await pool.connect()
    try {
      await holder.query('begin')
      await holder.query("select pg_advisory_xact_lock(hashtextextended('contested', 0))")
      await expect(impatient.serialize('contested', async () => 'nunca')).rejects.toMatchObject({
        code: 'PAYMENT_LOCK_TIMEOUT',
        statusCode: 503,
      })
    } finally {
      await holder.query('rollback')
      holder.release()
    }
  })

  it('o banco recusa valor, estorno acima do valor e status fora do conjunto', async () => {
    const insert = (amount: number, refunded: number, status: string, key: string) =>
      pool.query(
        `insert into payment.charges (tenant_key, reference, purpose, kind, amount_cents, currency, refunded_cents, status, provider, idempotency_key)
         values ('t', 'r', 'p', 'pix', $1, 'BRL', $2, $3, 'fake', $4)`,
        [amount, refunded, status, key],
      )
    await expect(insert(0, 0, 'pending', 'c1')).rejects.toThrow()
    await expect(insert(100, 101, 'approved', 'c2')).rejects.toThrow()
    await expect(insert(100, -1, 'approved', 'c3')).rejects.toThrow()
    await expect(insert(100, 0, 'bogus', 'c4')).rejects.toThrow()
    await insert(100, 100, 'refunded', 'c5')
  })
})

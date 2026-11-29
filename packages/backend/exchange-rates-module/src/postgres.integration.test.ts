/**
 * Needs Postgres: `EXCHANGE_RATES_TEST_DATABASE_URL` absent skips (an integration test that breaks the suite of whoever has no database gets switched off).
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'

import { createPostgresExchangeRateStore } from './exchangeRateStore'
import { ExchangeRatesRefreshJob } from './ExchangeRatesRefreshJob'
import { ExchangeRatesService } from './ExchangeRatesService'
import { createFakeRateProvider } from './providers/composite.providers'

const DATABASE_URL = process.env['EXCHANGE_RATES_TEST_DATABASE_URL']
const suite = DATABASE_URL ? describe : describe.skip

suite('Postgres store and refresh job', () => {
  let pool: import('pg').Pool
  let db: ReturnType<typeof import('drizzle-orm/node-postgres').drizzle>

  beforeAll(async () => {
    const { Pool } = await import('pg')
    const { drizzle } = await import('drizzle-orm/node-postgres')
    pool = new Pool({ connectionString: DATABASE_URL })
    db = drizzle({ client: pool })
    // The classic-format SQL straight from the package (the dev-dependency drizzle-orm 1.x migrator refuses the journal format hosts use).
    await pool.query('drop schema if exists "exchange_rates" cascade')
    for (const statement of readFileSync(join(__dirname, 'migrations', '0000_exchange_rates_base.sql'), 'utf8').split(
      '--> statement-breakpoint',
    ))
      await pool.query(statement)
  })

  afterAll(async () => {
    await pool?.end()
  })

  function build() {
    const service = new ExchangeRatesService({
      base: 'BRL',
      currencies: ['USD'],
      provider: createFakeRateProvider({ rates: { USD: 5.5 }, date: '2026-11-28' }),
      store: createPostgresExchangeRateStore(db as never),
    })
    return { service, job: new ExchangeRatesRefreshJob({ db: db as never, service }) }
  }

  it('upserts one row per pair and reads it back', async () => {
    const { service, job } = build()
    expect((await job.runOnce())?.updated).toEqual(['USD'])
    expect((await service.refresh({ force: true })).updated).toEqual(['USD'])
    const { rows } = await pool.query('select count(*)::int as total from "exchange_rates"."rates"')
    expect(rows[0].total).toBe(1)
    expect((await service.getSnapshot()).rates['USD']?.rate).toBe(5.5)
  })

  it('skips the run while another instance holds the advisory lock', async () => {
    const { job } = build()
    const holder = await pool.connect()
    try {
      await holder.query('begin')
      await holder.query('select pg_advisory_xact_lock(7204020)')
      expect(await job.runOnce()).toBeUndefined()
    } finally {
      await holder.query('rollback')
      holder.release()
    }
  })
})

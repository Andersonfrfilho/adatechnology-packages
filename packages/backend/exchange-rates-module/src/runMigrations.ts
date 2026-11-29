/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { join } from 'node:path'

import type { ExchangeRatesDatabase } from './database.types'

// Journal próprio (`drizzle.exchange_rates_migrations`): nunca colide com as migrations do host.
export const EXCHANGE_RATES_MIGRATIONS_TABLE = 'exchange_rates_migrations'

export function exchangeRatesMigrationsFolder(): string {
  return join(__dirname, 'migrations')
}

export type RunExchangeRatesMigrationsParams = {
  readonly db: ExchangeRatesDatabase
  // O `migrate` do driver do host (`drizzle-orm/node-postgres/migrator`, `drizzle-orm/bun-sql/migrator`...).
  readonly migrate: (db: never, config: { migrationsFolder: string; migrationsTable?: string }) => Promise<void>
}

export async function runExchangeRatesMigrations(params: RunExchangeRatesMigrationsParams): Promise<void> {
  await params.migrate(params.db as never, {
    migrationsFolder: exchangeRatesMigrationsFolder(),
    migrationsTable: EXCHANGE_RATES_MIGRATIONS_TABLE,
  })
}

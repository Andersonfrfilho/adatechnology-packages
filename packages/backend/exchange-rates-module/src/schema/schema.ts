/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Schema próprio (`pgSchema('exchange_rates')`): o host nunca versiona estas tabelas.
 * Cotação é global (sem tenant): uma linha por par base/moeda, sempre a última conhecida.
 */

import { doublePrecision, pgSchema, primaryKey, timestamp, varchar } from 'drizzle-orm/pg-core'

export const exchangeRatesSchema = pgSchema('exchange_rates')

export const exchangeRates = exchangeRatesSchema.table(
  'rates',
  {
    base: varchar('base', { length: 3 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull(),
    rate: doublePrecision('rate').notNull(),
    /** Dia da cotação (`YYYY-MM-DD`). */
    quotedOn: varchar('quoted_on', { length: 10 }).notNull(),
    source: varchar('source', { length: 64 }).notNull(),
    /** Quando o módulo buscou. É daqui que sai o "velho demais". */
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.base, table.currency] })],
)

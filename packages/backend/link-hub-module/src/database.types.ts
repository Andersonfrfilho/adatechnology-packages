/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'

// pg-core type, not a concrete driver: works with node-postgres, postgres.js or Bun SQL.
export type LinkHubDatabase = PgDatabase<PgQueryResultHKT, any, any>

export type DrizzleMigrateFunction = (
  db: never,
  config: { migrationsFolder: string; migrationsTable?: string },
) => Promise<void>

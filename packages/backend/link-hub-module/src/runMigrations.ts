/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { join } from 'node:path'

import type { DrizzleMigrateFunction, LinkHubDatabase } from './database.types'

// Own journal, outside the `link_hub` schema: the first migration is what creates that schema.
export const LINK_HUB_MIGRATIONS_TABLE = 'link_hub_migrations'

/** Classic folder layout (`meta/_journal.json`), read by the drizzle 0.x and 1.x migrators. */
export function linkHubMigrationsFolder(): string {
  return join(__dirname, 'migrations')
}

export type RunLinkHubMigrationsParams = {
  readonly db: LinkHubDatabase
  /** The host driver's `migrate` (`drizzle-orm/node-postgres/migrator`, `.../bun-sql/migrator`…). */
  readonly migrate: DrizzleMigrateFunction
}

export async function runLinkHubMigrations(params: RunLinkHubMigrationsParams): Promise<void> {
  await params.migrate(params.db as never, {
    migrationsFolder: linkHubMigrationsFolder(),
    migrationsTable: LINK_HUB_MIGRATIONS_TABLE,
  })
}

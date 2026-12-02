/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { join } from 'node:path'

import type { JobQueueDatabase } from './database.types'

// O journal vive em `drizzle.job_queue_migrations` (schema `drizzle`), fora de `job_queue`: a
// primeira migration é quem cria o schema `job_queue`, então o journal não pode morar lá dentro.
export const JOB_QUEUE_MIGRATIONS_TABLE = 'job_queue_migrations'

// As MESMAS migrations em dois formatos, porque os migrators do drizzle-orm não se entendem:
//   - `journal` (`migrations/`): `meta/_journal.json` do drizzle-kit 0.31, para drizzle-orm 0.x.
//   - `v1` (`migrations-v1/`): pasta `<timestamp>_<nome>/migration.sql`, para drizzle-orm 1.x.
export type JobQueueMigrationsLayout = 'journal' | 'v1'

const LAYOUT_DIRECTORY: Record<JobQueueMigrationsLayout, string> = {
  journal: 'migrations',
  v1: 'migrations-v1',
}

// Pasta das migrations embarcadas, para o host que prefere chamar o próprio migrator.
export function jobQueueMigrationsFolder(params: { readonly layout?: JobQueueMigrationsLayout } = {}): string {
  return join(__dirname, LAYOUT_DIRECTORY[params.layout ?? 'journal'])
}

export type RunJobQueueMigrationsParams = {
  readonly db: JobQueueDatabase
  // O `migrate` do driver do host (`drizzle-orm/node-postgres/migrator`, `.../bun-sql/migrator`...).
  readonly migrate: (db: never, config: { migrationsFolder: string; migrationsTable?: string }) => Promise<void>
  // Hosts com drizzle-orm 1.x passam `'v1'`; omitido, tenta `journal` e cai para `v1` se recusado.
  readonly layout?: JobQueueMigrationsLayout
}

// Mensagem do migrator 1.x ao receber pasta com journal; a recusa vem ANTES de qualquer SQL.
const OLD_FOLDER_REFUSAL = 'old drizzle-kit migration folders'

export async function runJobQueueMigrations(params: RunJobQueueMigrationsParams): Promise<void> {
  const run = (layout: JobQueueMigrationsLayout): Promise<void> =>
    params.migrate(params.db as never, {
      migrationsFolder: jobQueueMigrationsFolder({ layout }),
      migrationsTable: JOB_QUEUE_MIGRATIONS_TABLE,
    })

  if (params.layout) return run(params.layout)

  try {
    await run('journal')
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes(OLD_FOLDER_REFUSAL)) throw error
    await run('v1')
  }
}

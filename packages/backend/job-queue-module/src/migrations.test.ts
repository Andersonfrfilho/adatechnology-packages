/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const MIGRATIONS_DIR = join(__dirname, 'migrations')
const V1_DIR = join(__dirname, 'migrations-v1')

type JournalEntry = { readonly when: number; readonly tag: string }

function journalEntries(): readonly JournalEntry[] {
  const journal = JSON.parse(readFileSync(join(MIGRATIONS_DIR, 'meta', '_journal.json'), 'utf8')) as {
    entries: JournalEntry[]
  }
  return journal.entries
}

/** `when` truncado ao segundo, em UTC: `YYYYMMDDHHMMSS`, o mesmo que o drizzle-kit 1.x gera. */
function formatUTC(whenMs: number): string {
  return new Date(Math.floor(whenMs / 1000) * 1000).toISOString().replace(/[-:T]/g, '').slice(0, 14)
}

describe('migrations embarcadas', () => {
  it('há ao menos uma migration no journal', () => {
    expect(journalEntries().length).toBeGreaterThan(0)
  })

  it('todo CREATE é condicional', () => {
    for (const entry of journalEntries()) {
      const lines = readFileSync(join(MIGRATIONS_DIR, `${entry.tag}.sql`), 'utf8')
        .split('\n')
        .filter((line) => /^CREATE (SCHEMA|TABLE|(UNIQUE )?INDEX)\s/i.test(line))
      expect(lines.length).toBeGreaterThan(0)
      for (const line of lines) expect(line).toMatch(/IF NOT EXISTS/i)
    }
  })

  it('cada entrada do journal tem pasta v1 com o mesmo SQL, byte a byte', () => {
    for (const entry of journalEntries()) {
      const name = `${formatUTC(entry.when)}_${entry.tag.replace(/^\d+_/, '')}`
      const legacy = readFileSync(join(MIGRATIONS_DIR, `${entry.tag}.sql`))
      const v1 = readFileSync(join(V1_DIR, name, 'migration.sql'))
      expect(v1.equals(legacy)).toBe(true)
    }
  })

  it('as pastas v1 não têm journal nem snapshot — o migrator 1.x recusa o formato antigo', () => {
    const folders = readdirSync(V1_DIR, { withFileTypes: true }).filter((entry) => entry.isDirectory())
    expect(folders.length).toBe(journalEntries().length)
    for (const folder of folders) expect(readdirSync(join(V1_DIR, folder.name))).toEqual(['migration.sql'])
  })
})

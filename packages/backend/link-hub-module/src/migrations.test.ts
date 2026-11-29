/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const folder = join(__dirname, 'migrations')

describe('migrations', () => {
  it('journal lists exactly the SQL files, in order, and all of them stay in the link_hub schema', () => {
    const journal = JSON.parse(readFileSync(join(folder, 'meta', '_journal.json'), 'utf8')) as {
      entries: Array<{ tag: string }>
    }
    const files = readdirSync(folder)
      .filter((name) => name.endsWith('.sql'))
      .sort()
    expect(journal.entries.map((entry) => `${entry.tag}.sql`)).toEqual(files)
    for (const file of files) {
      const body = readFileSync(join(folder, file), 'utf8')
      expect(body).not.toMatch(/"public"\./)
      expect(body).not.toMatch(/CREATE TYPE/i)
    }
  })
})

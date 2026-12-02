/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Limite diário sob concorrência, contra Postgres de verdade. Só roda com `CONTENT_TEST_DATABASE_URL`
 * apontando para um banco DESCARTÁVEL (as migrations são aplicadas nele); sem a variável, é pulado.
 *
 *   CONTENT_TEST_DATABASE_URL=postgres://user:pass@localhost:5442/content_test bun test community.sql
 */

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { SQL } from 'bun'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/bun-sql'
import { migrate } from 'drizzle-orm/bun-sql/migrator'
import { CONTENT_ERROR_CODES } from '@adatechnology/content-contracts'

import { createContentModule } from '../ContentModule'
import { runContentMigrations } from '../runMigrations'
import { posts } from '../schema/schema'

const url = process.env.CONTENT_TEST_DATABASE_URL
const PARALLEL_CREATES = 10
const DAILY_LIMIT = 3

describe.skipIf(!url)('limite diário com Postgres real', () => {
  const companyId = randomUUID()
  const client = new SQL(url ?? 'postgres://unused')
  const db = drizzle({ client })

  beforeAll(async () => {
    await runContentMigrations({ db, migrate: migrate as never })
  })

  afterAll(async () => {
    await db.delete(posts).where(eq(posts.companyId, companyId))
    await client.close()
  })

  it('10 criações em paralelo da mesma conta gravam exatamente 3 e as outras 7 são 429', async () => {
    const module = createContentModule({
      db,
      providers: {
        communityAuthor: { resolveAuthor: async () => undefined, checkEligibility: async () => ({ eligible: true }) },
      },
    })
    const author = { companyId, accountId: 'account-race', defaultDisplayName: 'Maria S.' }

    // Títulos distintos: o mesmo título em paralelo colidiria no slug (409), não no limite.
    const results = await Promise.allSettled(
      Array.from({ length: PARALLEL_CREATES }, (_unused, index) =>
        module.useCases.createCommunityPost!.execute({
          author,
          input: { title: `Relato paralelo ${index}`, body: '' },
        }),
      ),
    )

    const created = results.filter((result) => result.status === 'fulfilled')
    const limited = results.filter(
      (result) =>
        result.status === 'rejected' &&
        (result.reason as { code?: string }).code === CONTENT_ERROR_CODES.COMMUNITY_DAILY_LIMIT,
    )
    expect(created).toHaveLength(DAILY_LIMIT)
    expect(limited).toHaveLength(PARALLEL_CREATES - DAILY_LIMIT)
    const stored = await db.select({ id: posts.id }).from(posts).where(eq(posts.companyId, companyId))
    expect(stored).toHaveLength(DAILY_LIMIT)
  })

  it('outra conta da mesma empresa não é afetada pela trava', async () => {
    const module = createContentModule({
      db,
      providers: {
        communityAuthor: { resolveAuthor: async () => undefined, checkEligibility: async () => ({ eligible: true }) },
      },
    })
    const author = { companyId, accountId: 'account-other', defaultDisplayName: 'João P.' }
    const post = await module.useCases.createCommunityPost!.execute({
      author,
      input: { title: 'Relato de outra conta', body: '' },
    })
    expect(post.status).toBe('draft')
  })
})

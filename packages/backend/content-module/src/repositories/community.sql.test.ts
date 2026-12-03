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
import { eq, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/bun-sql'
import { migrate } from 'drizzle-orm/bun-sql/migrator'
import { CONTENT_ERROR_CODES } from '@adatechnology/content-contracts'

import { createContentModule } from '../ContentModule'
import { runContentMigrations } from '../runMigrations'
import { contentSettings, postReports, posts } from '../schema/schema'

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
    await db.delete(postReports).where(eq(postReports.companyId, companyId))
    await db.delete(contentSettings).where(eq(contentSettings.companyId, companyId))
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

  it('12 uploads em paralelo da mesma conta gravam exatamente o teto de 24 h (limite × fotos por post)', async () => {
    const raceCompany = randomUUID()
    const module = createContentModule({
      db,
      providers: {
        imageStorage: { upload: async ({ key }) => ({ key, url: `https://cdn.test/${key}` }) },
        communityAuthor: { resolveAuthor: async () => undefined, checkEligibility: async () => ({ eligible: true }) },
      },
    })
    await module.useCases.updateContentSettings!.execute({
      companyId: raceCompany,
      input: { communityModeration: 'before', communityDailyLimit: 2, maxImagesPerPost: 2 },
    })
    const author = { companyId: raceCompany, accountId: 'account-photos', defaultDisplayName: 'Maria S.' }

    const results = await Promise.allSettled(
      Array.from({ length: 12 }, () =>
        module.useCases.uploadCommunityImage!.execute({
          author,
          bytes: new Uint8Array([1, 2, 3]),
          mimeType: 'image/png',
        }),
      ),
    )

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(4)
    const [counted] = await db.execute<{ total: number }>(
      sql`select count(*)::int as total from content.community_images where company_id = ${raceCompany}`,
    )
    expect(counted?.total).toBe(4)
    await db.execute(sql`delete from content.community_images where company_id = ${raceCompany}`)
    await db.delete(contentSettings).where(eq(contentSettings.companyId, raceCompany))
  })

  it('aprovar com updatedAt velho é 409 no banco (escrita condicional); arquivado sai da fila e da contagem', async () => {
    const guardCompany = randomUUID()
    const module = createContentModule({
      db,
      providers: {
        communityAuthor: { resolveAuthor: async () => undefined, checkEligibility: async () => ({ eligible: true }) },
      },
    })
    const { useCases } = module
    const author = { companyId: guardCompany, accountId: 'account-guard', defaultDisplayName: 'Ana M.' }
    const staff = { companyId: guardCompany, actorUserId: 'staff-1' }
    const draft = await useCases.createCommunityPost!.execute({ author, input: { title: 'Guarda', body: 'texto bom' } })
    const sent = await useCases.submitCommunityPost!.execute({ author, id: draft.id, termsAccepted: true })
    await useCases.updateOwnCommunityPost!.execute({ author, id: draft.id, input: { body: 'texto trocado' } })

    await expect(
      useCases.approveCommunityPost!.execute({ ...staff, id: draft.id, expectedUpdatedAt: sent.updatedAt }),
    ).rejects.toMatchObject({ statusCode: 409, code: CONTENT_ERROR_CODES.POST_STATE_CHANGED })
    expect((await useCases.countPosts.execute({ companyId: guardCompany })).pendingReview).toBe(1)

    const fresh = await useCases.getOwnCommunityPost!.execute({ author, id: draft.id })
    await useCases.approveCommunityPost!.execute({ ...staff, id: draft.id, expectedUpdatedAt: fresh.updatedAt })
    await useCases.updateOwnCommunityPost!.execute({ author, id: draft.id, input: { body: 'edição pendente' } })
    await useCases.archivePost.execute({ ...staff, id: draft.id })

    const queue = await useCases.listPosts.execute({
      companyId: guardCompany,
      status: 'pending_review',
      origin: 'community',
    })
    expect(queue.data).toHaveLength(0)
    expect((await useCases.countPosts.execute({ companyId: guardCompany })).pendingReview).toBe(0)
    await db.delete(posts).where(eq(posts.companyId, guardCompany))
  })

  it('contagem por origem: padrão staff, community e all batem com a lista', async () => {
    const countCompany = randomUUID()
    const module = createContentModule({ db })
    const { useCases } = module
    const base = {
      companyId: countCompany,
      body: 'texto',
      status: 'published',
      publishedAt: new Date('2026-11-01T12:00:00Z'),
    }
    await db.insert(posts).values([
      { ...base, slug: 'staff-1', shortId: 'cnt001', title: 'Equipe', origin: 'staff' },
      { ...base, slug: 'comunidade-1', shortId: 'cnt002', title: 'Hóspede 1', origin: 'community' },
      { ...base, slug: 'comunidade-2', shortId: 'cnt003', title: 'Hóspede 2', origin: 'community' },
    ])

    const published = async (origin?: 'staff' | 'community' | 'all') =>
      (await useCases.countPosts.execute({ companyId: countCompany, ...(origin ? { origin } : {}) })).published
    expect(await published()).toBe(1)
    expect(await published('community')).toBe(2)
    expect(await published('all')).toBe(3)
    const listed = await useCases.listPosts.execute({ companyId: countCompany, status: 'published', origin: 'all' })
    expect(listed.pagination.total).toBe(3)
    await db.delete(posts).where(eq(posts.companyId, countCompany))
  })

  describe('moderação, configuração e denúncias', () => {
    const staff = { companyId, actorUserId: 'staff-1' }
    const moderationAuthor = { companyId, accountId: 'account-moderation', defaultDisplayName: 'Ana M.' }
    const build = () =>
      createContentModule({
        db,
        providers: {
          communityAuthor: { resolveAuthor: async () => undefined, checkEligibility: async () => ({ eligible: true }) },
        },
      })

    it('configuração: sem linha é o padrão e atualizar duas vezes é upsert', async () => {
      const { useCases } = build()
      expect((await useCases.getContentSettings!.execute({ companyId })).communityDailyLimit).toBe(3)
      const input = { communityModeration: 'after', communityDailyLimit: 7, maxImagesPerPost: 5 } as const
      await useCases.updateContentSettings!.execute({ companyId, input })
      await useCases.updateContentSettings!.execute({ companyId, input: { ...input, communityDailyLimit: 9 } })
      expect(await useCases.getContentSettings!.execute({ companyId })).toEqual({ ...input, communityDailyLimit: 9 })
      const stored = await db.select().from(contentSettings).where(eq(contentSettings.companyId, companyId))
      expect(stored).toHaveLength(1)
      await useCases.updateContentSettings!.execute({
        companyId,
        input: { communityModeration: 'before', communityDailyLimit: 50, maxImagesPerPost: 12 },
      })
    })

    it('revisão: aprovar copia o texto novo para as colunas vivas, aprovar post em análise publica', async () => {
      const { useCases } = build()
      const draft = await useCases.createCommunityPost!.execute({
        author: moderationAuthor,
        input: { title: 'Relato com revisão', body: 'texto antigo' },
      })
      await useCases.submitCommunityPost!.execute({ author: moderationAuthor, id: draft.id, termsAccepted: true })
      const approved = await useCases.approveCommunityPost!.execute({ ...staff, id: draft.id })
      expect(approved.status).toBe('published')

      await useCases.updateOwnCommunityPost!.execute({
        author: moderationAuthor,
        id: draft.id,
        input: { title: 'Título revisado', body: 'texto novo' },
      })
      const live = await useCases.getPublishedPostBySlug.execute({ companyId, slug: approved.slug })
      expect(live.body).toBe('texto antigo')
      expect((await useCases.countPosts.execute({ companyId })).pendingReview).toBeGreaterThanOrEqual(1)
      const [shape] = await db.execute<{ kind: string; state: string }>(
        sql`select jsonb_typeof(pending_revision) as kind, pending_revision ->> 'state' as state from content.posts where id = ${draft.id}`,
      )
      expect(shape).toEqual({ kind: 'object', state: 'pending' })

      const merged = await useCases.approveCommunityPost!.execute({ ...staff, id: draft.id })
      expect(merged.pendingRevision).toBeNull()
      const after = await useCases.getPublishedPostBySlug.execute({ companyId, slug: approved.slug })
      expect(after).toMatchObject({ title: 'Título revisado', body: 'texto novo' })

      const [stored] = await db.select({ revision: posts.pendingRevision }).from(posts).where(eq(posts.id, draft.id))
      expect(stored?.revision).toBeNull()
    })

    it('fila: status pending_review lista em análise e edição pendente (jsonb objeto e string), igual à contagem', async () => {
      const { useCases } = build()
      const queueCompany = randomUUID()
      const queueStaff = { companyId: queueCompany, actorUserId: 'staff-1' }
      const queueAuthor = { companyId: queueCompany, accountId: 'account-queue', defaultDisplayName: 'Rui Q.' }
      await useCases.updateContentSettings!.execute({
        companyId: queueCompany,
        input: { communityModeration: 'before', communityDailyLimit: 10, maxImagesPerPost: 12 },
      })
      const create = async (title: string) => {
        const draft = await useCases.createCommunityPost!.execute({ author: queueAuthor, input: { title, body: 'x' } })
        await useCases.submitCommunityPost!.execute({ author: queueAuthor, id: draft.id, termsAccepted: true })
        return draft
      }
      const inReview = await create('Fila em análise')
      const edited = await create('Fila com edição')
      await useCases.approveCommunityPost!.execute({ ...queueStaff, id: edited.id })
      await useCases.updateOwnCommunityPost!.execute({ author: queueAuthor, id: edited.id, input: { body: 'novo' } })
      const legacy = await create('Fila legado string')
      await useCases.approveCommunityPost!.execute({ ...queueStaff, id: legacy.id })
      await useCases.updateOwnCommunityPost!.execute({ author: queueAuthor, id: legacy.id, input: { body: 'novo' } })
      // Linha antiga: o driver gravava o jsonb como string escalar.
      await db.execute(
        sql`update content.posts set pending_revision = to_jsonb(pending_revision::text) where id = ${legacy.id}`,
      )
      await create('Publicado limpo').then((post) =>
        useCases.approveCommunityPost!.execute({ ...queueStaff, id: post.id }),
      )

      const queue = await useCases.listPosts.execute({
        companyId: queueCompany,
        status: 'pending_review',
        origin: 'community',
      })
      expect(queue.data.map((post) => post.id).sort()).toEqual([inReview.id, edited.id, legacy.id].sort())
      expect((await useCases.countPosts.execute({ companyId: queueCompany })).pendingReview).toBe(3)
      await db.delete(posts).where(eq(posts.companyId, queueCompany))
      await db.delete(contentSettings).where(eq(contentSettings.companyId, queueCompany))
    })

    it('denúncias: criar, contar por post numa consulta, listar, resolver (idempotente) e 404 fora do público', async () => {
      const { useCases } = build()
      const draft = await useCases.createCommunityPost!.execute({
        author: moderationAuthor,
        input: { title: 'Relato denunciado', body: '' },
      })
      await expect(
        useCases.createPostReport!.execute({ companyId, postId: draft.id, input: { reason: 'ainda rascunho' } }),
      ).rejects.toMatchObject({ statusCode: 404 })
      await useCases.submitCommunityPost!.execute({ author: moderationAuthor, id: draft.id, termsAccepted: true })
      await useCases.approveCommunityPost!.execute({ ...staff, id: draft.id })

      const first = await useCases.createPostReport!.execute({
        companyId,
        postId: draft.id,
        input: { reason: 'motivo um' },
      })
      await useCases.createPostReport!.execute({ companyId, postId: draft.id, input: { reason: 'motivo dois' } })
      expect((await useCases.getPost.execute({ companyId, id: draft.id })).openReportCount).toBe(2)

      const resolved = await useCases.resolvePostReport!.execute({ ...staff, id: first.id })
      const again = await useCases.resolvePostReport!.execute({ companyId, actorUserId: 'outro', id: first.id })
      expect(again).toEqual(resolved)
      expect(resolved.resolvedBy).toBe('staff-1')
      const list = await useCases.listPosts.execute({ companyId, origin: 'community' })
      expect(list.data.find((post) => post.id === draft.id)?.openReportCount).toBe(1)
      const open = await useCases.listPostReports!.execute({ companyId })
      expect(open.pagination.total).toBe(1)
      expect(open.data[0]?.post).toEqual({ id: draft.id, title: 'Relato denunciado', slug: expect.any(String) })
      const done = await useCases.listPostReports!.execute({ companyId, status: 'resolved' })
      expect(done.data.map((report) => report.id)).toEqual([first.id])
      await expect(
        useCases.resolvePostReport!.execute({ companyId: randomUUID(), actorUserId: 'x', id: first.id }),
      ).rejects.toMatchObject({ statusCode: 404 })
    })
  })
})

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Posts da comunidade, lado da equipe: decisões e máquina de estados, lote, configuração, denúncias,
 * trava de somente leitura nos use cases da equipe e hooks só com ids.
 */

import { describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'
import {
  CONTENT_ERROR_CODES,
  COMMUNITY_REVISION_STATE,
  POST_STATUS,
  type CommunityAuthorPort,
  type CommunityPostReviewedEvent,
  type ContentImageStoragePort,
  type LoggerPort,
  type PostChangedEvent,
  type PostReportedEvent,
} from '@adatechnology/content-contracts'

import { buildTestModule } from '../testing/buildTestModule'
import type { CommunityAuthorContext } from './types/community.types'

const COMPANY = randomUUID()
const OTHER_COMPANY = randomUUID()
const ACTOR = 'staff-user-1'
const TITLE = 'Titulo muito reservado do hospede'
const DISPLAY_NAME = 'Mariazinha Reservada'

function author(accountId = 'account-a'): CommunityAuthorContext {
  return { companyId: COMPANY, accountId, defaultDisplayName: DISPLAY_NAME, referenceMonth: '2026-10' }
}

function imageStorage(): ContentImageStoragePort {
  return { upload: async ({ key }) => ({ key, url: `https://cdn.test/${key}` }) }
}

function setup(options: { moderation?: 'before' | 'after'; failHooks?: boolean } = {}) {
  const changed: PostChangedEvent[] = []
  const reviewed: CommunityPostReviewedEvent[] = []
  const reported: PostReportedEvent[] = []
  const logs: { message: string; meta: unknown }[] = []
  const logger: LoggerPort = {
    debug: () => undefined,
    info: () => undefined,
    warn: () => undefined,
    error: (message, meta) => logs.push({ message, meta }),
  }
  const port: CommunityAuthorPort = {
    resolveAuthor: async () => undefined,
    checkEligibility: async () => ({ eligible: true }),
  }
  const failIfAsked = (): void => {
    if (options.failHooks) throw new Error('hook caiu')
  }
  const built = buildTestModule({
    communityAuthor: port,
    imageStorage: imageStorage(),
    logger,
    hooks: {
      onPostChanged: (event) => void changed.push(event),
      onCommunityPostReviewed: (event) => {
        reviewed.push(event)
        failIfAsked()
      },
      onPostReported: (event) => void reported.push(event),
    },
  })
  built.communityStore.setSettings(COMPANY, { communityModeration: options.moderation ?? 'before' })
  const { useCases } = built.module
  const staff = { companyId: COMPANY, actorUserId: ACTOR }
  return {
    ...built,
    useCases,
    changed,
    reviewed,
    reported,
    logs,
    logger,
    staff,
    async createDraft(title = TITLE) {
      return useCases.createCommunityPost!.execute({ author: author(), input: { title, body: 'texto do relato' } })
    },
    async createPending(title = TITLE) {
      const draft = await this.createDraft(title)
      return useCases.submitCommunityPost!.execute({ author: author(), id: draft.id, termsAccepted: true })
    },
    async createPublished(title = TITLE) {
      const pending = await this.createPending(title)
      return useCases.approveCommunityPost!.execute({ ...staff, id: pending.id })
    },
    async createPublishedWithRevision() {
      const published = await this.createPublished()
      const result = await useCases.uploadCommunityImage!.execute({
        author: author(),
        bytes: new Uint8Array([1, 2, 3]),
        mimeType: 'image/png',
      })
      await useCases.updateOwnCommunityPost!.execute({
        author: author(),
        id: published.id,
        input: { title: 'Titulo novo', body: `corpo novo\n\n![vista](${result.url})` },
      })
      return { published, imageUrl: result.url }
    },
    setStatus(id: string, status: string) {
      return built.store.update({
        companyId: COMPANY,
        id,
        values: { status, publishedAt: status === POST_STATUS.PUBLISHED ? built.clock.now() : null },
      })
    },
    clearEvents() {
      changed.length = 0
      reviewed.length = 0
    },
  }
}

type Setup = ReturnType<typeof setup>

describe('aprovar', () => {
  it('pending_review vira published com publishedAt, e o público passa a ler', async () => {
    const t = setup()
    const pending = await t.createPending()
    await expect(
      t.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: pending.slug }),
    ).rejects.toThrow()
    const approved = await t.useCases.approveCommunityPost!.execute({ ...t.staff, id: pending.id })
    expect(approved.status).toBe(POST_STATUS.PUBLISHED)
    expect(approved.publishedAt).toBe(t.clock.now().toISOString())
    const publicPost = await t.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: pending.slug })
    expect(publicPost.title).toBe(TITLE)
  })

  it('publicado com revisão: o público lê o antigo até aprovar; depois, o novo (capa, tempo de leitura, sem revisão)', async () => {
    const t = setup()
    const { published, imageUrl } = await t.createPublishedWithRevision()
    const before = await t.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: published.slug })
    expect(before.title).toBe(TITLE)
    expect(before.body).toBe('texto do relato')

    t.clearEvents()
    const approved = await t.useCases.approveCommunityPost!.execute({ ...t.staff, id: published.id })
    expect(approved.status).toBe(POST_STATUS.PUBLISHED)
    expect(approved.pendingRevision).toBeNull()
    const after = await t.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: published.slug })
    expect(after.title).toBe('Titulo novo')
    expect(after.body).toContain('corpo novo')
    expect(after.coverImageUrl).toBe(imageUrl)
    expect(after.slug).toBe(published.slug)
    expect(t.reviewed).toEqual([
      {
        companyId: COMPANY,
        postId: published.id,
        authorAccountId: 'account-a',
        decision: 'approved',
        target: 'revision',
        actorUserId: ACTOR,
        statusBefore: POST_STATUS.PUBLISHED,
        statusAfter: POST_STATUS.PUBLISHED,
      },
    ])
    expect(t.changed.map((event) => event.type)).toEqual(['updated'])
  })

  it('post da equipe e post de outra empresa são 404', async () => {
    const t = setup()
    const staffPost = await t.useCases.createPost.execute({ companyId: COMPANY, input: { title: 'Da equipe' } })
    await expect(t.useCases.approveCommunityPost!.execute({ ...t.staff, id: staffPost.id })).rejects.toMatchObject({
      statusCode: 404,
    })
    const pending = await t.createPending()
    await expect(
      t.useCases.approveCommunityPost!.execute({ companyId: OTHER_COMPANY, actorUserId: ACTOR, id: pending.id }),
    ).rejects.toMatchObject({ statusCode: 404 })
  })
})

describe('recusar', () => {
  it('pending_review vira rejected com a nota; o autor a vê', async () => {
    const t = setup()
    const pending = await t.createPending()
    const rejected = await t.useCases.rejectCommunityPost!.execute({
      ...t.staff,
      id: pending.id,
      input: { note: 'Falta contexto' },
    })
    expect(rejected.status).toBe(POST_STATUS.REJECTED)
    expect(rejected.reviewNote).toBe('Falta contexto')
    const own = await t.useCases.getOwnCommunityPost!.execute({ author: author(), id: pending.id })
    expect(own.reviewNote).toBe('Falta contexto')
  })

  it('revisão recusada: o post continua no ar com o texto antigo e a revisão fica com state rejected', async () => {
    const t = setup()
    const { published } = await t.createPublishedWithRevision()
    t.clearEvents()
    const result = await t.useCases.rejectCommunityPost!.execute({
      ...t.staff,
      id: published.id,
      input: { note: 'Foto inadequada' },
    })
    expect(result.status).toBe(POST_STATUS.PUBLISHED)
    expect(result.reviewNote).toBe('Foto inadequada')
    expect(result.pendingRevision?.state).toBe(COMMUNITY_REVISION_STATE.REJECTED)
    const live = await t.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: published.slug })
    expect(live.title).toBe(TITLE)
    expect(t.reviewed[0]).toMatchObject({ decision: 'rejected', target: 'revision' })
    await expect(t.useCases.approveCommunityPost!.execute({ ...t.staff, id: published.id })).rejects.toMatchObject({
      statusCode: 409,
    })
  })

  it.each([undefined, '', '   '])('nota %p é recusada e nada muda', async (note) => {
    const t = setup()
    const pending = await t.createPending()
    await expect(
      t.useCases.rejectCommunityPost!.execute({ ...t.staff, id: pending.id, input: { note } as { note: string } }),
    ).rejects.toThrow()
    expect((await t.store.findById({ companyId: COMPANY, id: pending.id }))?.status).toBe(POST_STATUS.PENDING_REVIEW)
  })
})

describe('fila de moderação (filtro pending_review)', () => {
  it('lista post em análise e post publicado com edição pendente, igual à contagem', async () => {
    const t = setup()
    const inReview = await t.createPending('Em analise')
    const { published } = await t.createPublishedWithRevision()
    await t.createPublished('Publicado sem edicao')
    const queue = await t.useCases.listPosts.execute({
      companyId: COMPANY,
      status: POST_STATUS.PENDING_REVIEW,
      origin: 'community',
    })
    expect(queue.data.map((post) => post.id).sort()).toEqual([inReview.id, published.id].sort())
    const counts = await t.useCases.countPosts.execute({ companyId: COMPANY })
    expect(counts.pendingReview).toBe(queue.pagination.total)
  })

  it('edição recusada sai da fila', async () => {
    const t = setup()
    const { published } = await t.createPublishedWithRevision()
    await t.useCases.rejectCommunityPost!.execute({ ...t.staff, id: published.id, input: { note: 'Não' } })
    const queue = await t.useCases.listPosts.execute({
      companyId: COMPANY,
      status: POST_STATUS.PENDING_REVIEW,
      origin: 'community',
    })
    expect(queue.data).toHaveLength(0)
  })
})

describe('despublicar e arquivar', () => {
  it('despublicar tira do ar, vira rejected com a nota opcional e leva a revisão aberta', async () => {
    const t = setup()
    const { published } = await t.createPublishedWithRevision()
    const result = await t.useCases.unpublishCommunityPost!.execute({
      ...t.staff,
      id: published.id,
      input: { note: 'Denúncias' },
    })
    expect(result.status).toBe(POST_STATUS.REJECTED)
    expect(result.reviewNote).toBe('Denúncias')
    expect(result.pendingRevision).toBeNull()
    await expect(
      t.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: published.slug }),
    ).rejects.toMatchObject({ statusCode: 404 })
    const counts = await t.useCases.countPosts.execute({ companyId: COMPANY })
    expect(counts).toMatchObject({ pendingReview: 0, rejected: 1 })
  })

  it('arquivar vale em qualquer estado, tira do ar e é idempotente (sem novo aviso)', async () => {
    const t = setup()
    const published = await t.createPublished()
    t.clearEvents()
    const archived = await t.useCases.archiveCommunityPost!.execute({ ...t.staff, id: published.id })
    expect(archived.status).toBe(POST_STATUS.ARCHIVED)
    await expect(
      t.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: published.slug }),
    ).rejects.toMatchObject({ statusCode: 404 })
    expect(t.reviewed).toHaveLength(1)
    const again = await t.useCases.archiveCommunityPost!.execute({ ...t.staff, id: published.id })
    expect(again.status).toBe(POST_STATUS.ARCHIVED)
    expect(t.reviewed).toHaveLength(1)
    expect(t.changed).toHaveLength(1)
  })
})

type Action = 'approve' | 'reject' | 'unpublish' | 'archive'
type Cell = { from: string; action: Action; expected: string | 409 }

// Coluna "equipe" da máquina de estados do design (`published` aqui é sem revisão aberta).
const STATE_MACHINE: Cell[] = [
  { from: 'draft', action: 'approve', expected: 409 },
  { from: 'draft', action: 'reject', expected: 409 },
  { from: 'draft', action: 'unpublish', expected: 409 },
  { from: 'draft', action: 'archive', expected: 'archived' },
  { from: 'pending_review', action: 'approve', expected: 'published' },
  { from: 'pending_review', action: 'reject', expected: 'rejected' },
  { from: 'pending_review', action: 'unpublish', expected: 409 },
  { from: 'pending_review', action: 'archive', expected: 'archived' },
  { from: 'published', action: 'approve', expected: 409 },
  { from: 'published', action: 'reject', expected: 409 },
  { from: 'published', action: 'unpublish', expected: 'rejected' },
  { from: 'published', action: 'archive', expected: 'archived' },
  { from: 'rejected', action: 'approve', expected: 409 },
  { from: 'rejected', action: 'reject', expected: 409 },
  { from: 'rejected', action: 'unpublish', expected: 409 },
  { from: 'rejected', action: 'archive', expected: 'archived' },
  { from: 'archived', action: 'approve', expected: 409 },
  { from: 'archived', action: 'reject', expected: 409 },
  { from: 'archived', action: 'unpublish', expected: 409 },
  { from: 'archived', action: 'archive', expected: 'archived' },
]

function runAction(t: Setup, action: Action, id: string) {
  const { useCases, staff } = t
  const actions = {
    approve: () => useCases.approveCommunityPost!.execute({ ...staff, id }),
    reject: () => useCases.rejectCommunityPost!.execute({ ...staff, id, input: { note: 'motivo' } }),
    unpublish: () => useCases.unpublishCommunityPost!.execute({ ...staff, id }),
    archive: () => useCases.archiveCommunityPost!.execute({ ...staff, id }),
  }
  return actions[action]()
}

describe('máquina de estados: coluna da equipe, uma célula por teste', () => {
  it.each(STATE_MACHINE)('$action em $from → $expected', async ({ from, action, expected }) => {
    const t = setup()
    const draft = await t.createDraft()
    await t.setStatus(draft.id, from)
    t.clearEvents()
    if (expected === 409) {
      await expect(runAction(t, action, draft.id)).rejects.toMatchObject({
        code: CONTENT_ERROR_CODES.INVALID_TRANSITION,
        statusCode: 409,
        publicDetails: { from, action },
      })
      expect(t.reviewed).toHaveLength(0)
      expect(t.changed).toHaveLength(0)
      expect((await t.store.findById({ companyId: COMPANY, id: draft.id }))?.status).toBe(from)
      return
    }
    const result = await runAction(t, action, draft.id)
    expect(result.status as string).toBe(expected)
  })

  it('cobre toda combinação de estado e ação', () => {
    expect(STATE_MACHINE).toHaveLength(5 * 4)
  })
})

describe('lote', () => {
  it('1 id inexistente em 3: 2 ok, 1 falha com código, e o lote não aborta', async () => {
    const t = setup()
    const first = await t.createPending('Primeiro')
    const second = await t.createPending('Segundo')
    const missing = randomUUID()
    const result = await t.useCases.moderateCommunityPostsInBulk!.execute({
      ...t.staff,
      input: { action: 'approve', ids: [first.id, missing, second.id] },
    })
    expect(result.succeeded).toEqual([first.id, second.id])
    expect(result.failed).toEqual([
      { id: missing, code: CONTENT_ERROR_CODES.POST_NOT_FOUND, message: 'Post não encontrado.' },
    ])
    expect((await t.store.findById({ companyId: COMPANY, id: second.id }))?.status).toBe(POST_STATUS.PUBLISHED)
  })

  it('transição inválida de um item aparece como 409 só nele', async () => {
    const t = setup()
    const pending = await t.createPending('Primeiro')
    const draft = await t.createDraft('Rascunho')
    const result = await t.useCases.moderateCommunityPostsInBulk!.execute({
      ...t.staff,
      input: { action: 'approve', ids: [pending.id, draft.id] },
    })
    expect(result.succeeded).toEqual([pending.id])
    expect(result.failed.map((item) => item.code)).toEqual([CONTENT_ERROR_CODES.INVALID_TRANSITION])
  })

  it('reject exige nota (erro do pedido), unpublish e archive usam a ação certa, ids repetidos contam uma vez', async () => {
    const t = setup()
    const one = await t.createPublished('Um')
    const two = await t.createPublished('Dois')
    await expect(
      t.useCases.moderateCommunityPostsInBulk!.execute({ ...t.staff, input: { action: 'reject', ids: [one.id] } }),
    ).rejects.toThrow()
    const unpublished = await t.useCases.moderateCommunityPostsInBulk!.execute({
      ...t.staff,
      input: { action: 'unpublish', ids: [one.id, one.id], note: 'x' },
    })
    expect(unpublished.succeeded).toEqual([one.id])
    expect((await t.store.findById({ companyId: COMPANY, id: one.id }))?.reviewNote).toBe('x')
    const archived = await t.useCases.moderateCommunityPostsInBulk!.execute({
      ...t.staff,
      input: { action: 'archive', ids: [one.id, two.id] },
    })
    expect(archived.succeeded).toEqual([one.id, two.id])
  })

  it('0 ou mais de 100 ids são recusados', async () => {
    const t = setup()
    const run = (ids: string[]) =>
      t.useCases.moderateCommunityPostsInBulk!.execute({ ...t.staff, input: { action: 'archive', ids } })
    await expect(run([])).rejects.toThrow()
    await expect(run(Array.from({ length: 101 }, () => randomUUID()))).rejects.toThrow()
  })

  it('erro inesperado de um item vira falha genérica, sem a mensagem interna', async () => {
    const t = setup()
    const pending = await t.createPending()
    const originalUpdate = t.store.update.bind(t.store)
    t.store.update = async () => {
      throw new Error('connection string postgres://user:segredo@host')
    }
    const result = await t.useCases.moderateCommunityPostsInBulk!.execute({
      ...t.staff,
      input: { action: 'approve', ids: [pending.id] },
    })
    t.store.update = originalUpdate
    expect(result.failed).toHaveLength(1)
    expect(JSON.stringify(result)).not.toContain('segredo')
  })
})

describe('trava de somente leitura nos use cases da equipe', () => {
  it('updatePost, publishPost, unpublishPost, saveAsTemplate, createFromTemplate e republishPost são 409 READ_ONLY', async () => {
    const t = setup()
    const post = await t.createPublished()
    const { companyId } = t.staff
    const attempts = [
      () => t.useCases.updatePost.execute({ companyId, id: post.id, input: { title: 'Mexi' } }),
      () => t.useCases.publishPost.execute({ companyId, id: post.id }),
      () => t.useCases.unpublishPost.execute({ companyId, id: post.id }),
      () => t.useCases.saveAsTemplate.execute({ companyId, id: post.id }),
      () => t.useCases.createFromTemplate.execute({ companyId, id: post.id }),
      () => t.useCases.republishPost.execute({ companyId, id: post.id }),
    ]
    for (const attempt of attempts) {
      await expect(attempt()).rejects.toMatchObject({
        code: CONTENT_ERROR_CODES.COMMUNITY_POST_READ_ONLY,
        statusCode: 409,
      })
    }
    const row = await t.store.findById({ companyId, id: post.id })
    expect(row?.title).toBe(TITLE)
    expect(row?.status).toBe(POST_STATUS.PUBLISHED)
  })

  it('o post da equipe continua editável e arquivar/ler pelo painel segue valendo para os dois', async () => {
    const t = setup()
    const { companyId } = t.staff
    const staffPost = await t.useCases.createPost.execute({ companyId, input: { title: 'Da equipe' } })
    await expect(
      t.useCases.updatePost.execute({ companyId, id: staffPost.id, input: { title: 'Nova' } }),
    ).resolves.toBeDefined()
    const community = await t.createPublished()
    expect((await t.useCases.getPost.execute({ companyId, id: community.id })).origin).toBe('community')
    expect((await t.useCases.archivePost.execute({ companyId, id: community.id, actorUserId: ACTOR })).status).toBe(
      POST_STATUS.ARCHIVED,
    )
  })
})

describe('configuração', () => {
  it('sem linha devolve o padrão; atualizar grava, vale na hora e é upsert', async () => {
    const t = setup()
    const { useCases } = t
    expect(await useCases.getContentSettings!.execute({ companyId: OTHER_COMPANY })).toEqual({
      communityModeration: 'before',
      communityDailyLimit: 3,
      maxImagesPerPost: 12,
    })
    const input = { communityModeration: 'after', communityDailyLimit: 5, maxImagesPerPost: 8 } as const
    expect(await useCases.updateContentSettings!.execute({ companyId: OTHER_COMPANY, input })).toEqual(input)
    await useCases.updateContentSettings!.execute({
      companyId: OTHER_COMPANY,
      input: { ...input, communityDailyLimit: 9 },
    })
    expect((await useCases.getContentSettings!.execute({ companyId: OTHER_COMPANY })).communityDailyLimit).toBe(9)
    expect((await useCases.getContentSettings!.execute({ companyId: COMPANY })).communityModeration).toBe('before')
  })

  it.each([
    { communityModeration: 'x', communityDailyLimit: 3, maxImagesPerPost: 12 },
    { communityModeration: 'before', communityDailyLimit: 0, maxImagesPerPost: 12 },
    { communityModeration: 'before', communityDailyLimit: 3, maxImagesPerPost: 31 },
    { communityModeration: 'before', communityDailyLimit: 3 },
  ])('entrada inválida %p é recusada', async (input) => {
    const t = setup()
    await expect(
      t.useCases.updateContentSettings!.execute({ companyId: COMPANY, input: input as never }),
    ).rejects.toThrow()
  })
})

describe('denúncias', () => {
  it('post da equipe, rascunho, em análise e inexistente são 404; publicado é aceito e avisa o hook', async () => {
    const t = setup()
    const { companyId } = t.staff
    const staffPost = await t.useCases.createPost.execute({ companyId, input: { title: 'Da equipe' } })
    await t.useCases.publishPost.execute({ companyId, id: staffPost.id })
    const draft = await t.createDraft('Rascunho')
    const pending = await t.createPending('Em análise')
    const published = await t.createPublished('No ar')
    const input = { reason: 'Conteúdo ofensivo' }
    for (const postId of [staffPost.id, draft.id, pending.id, randomUUID()]) {
      await expect(t.useCases.createPostReport!.execute({ companyId, postId, input })).rejects.toMatchObject({
        statusCode: 404,
      })
    }
    await expect(
      t.useCases.createPostReport!.execute({ companyId: OTHER_COMPANY, postId: published.id, input }),
    ).rejects.toMatchObject({ statusCode: 404 })
    expect(t.reported).toHaveLength(0)

    const report = await t.useCases.createPostReport!.execute({ companyId, postId: published.id, input })
    expect(report).toMatchObject({ postId: published.id, reason: 'Conteúdo ofensivo', resolvedAt: null })
    expect(t.reported).toEqual([{ companyId, postId: published.id, reportId: report.id }])
  })

  it('motivo curto demais ou ausente é recusado', async () => {
    const t = setup()
    const published = await t.createPublished()
    for (const reason of ['', 'ab', 'x'.repeat(301)]) {
      await expect(
        t.useCases.createPostReport!.execute({ companyId: COMPANY, postId: published.id, input: { reason } }),
      ).rejects.toThrow()
    }
  })

  it('lista abertas e resolvidas separadas, mais recentes primeiro, com paginação', async () => {
    const t = setup()
    const published = await t.createPublished()
    const ids: string[] = []
    for (const reason of ['primeira', 'segunda', 'terceira']) {
      const report = await t.useCases.createPostReport!.execute({
        companyId: COMPANY,
        postId: published.id,
        input: { reason },
      })
      ids.push(report.id)
      t.clock.advanceMinutes(1)
    }
    await t.useCases.resolvePostReport!.execute({ ...t.staff, id: ids[0]! })
    const open = await t.useCases.listPostReports!.execute({ companyId: COMPANY })
    expect(open.data.map((report) => report.reason)).toEqual(['terceira', 'segunda'])
    expect(open.pagination.total).toBe(2)
    expect(open.data.every((report) => report.post.id === published.id)).toBe(true)
    expect(open.data[0]?.post).toEqual({ id: published.id, title: TITLE, slug: expect.any(String) })
    const resolved = await t.useCases.listPostReports!.execute({ companyId: COMPANY, status: 'resolved' })
    expect(resolved.data.map((report) => report.id)).toEqual([ids[0]!])
    const page = await t.useCases.listPostReports!.execute({ companyId: COMPANY, page: 2, pageSize: 1 })
    expect(page.data.map((report) => report.reason)).toEqual(['segunda'])
    const other = await t.useCases.listPostReports!.execute({ companyId: OTHER_COMPANY })
    expect(other.data).toHaveLength(0)
  })

  it('resolver é idempotente (mantém o primeiro autor), e denúncia inexistente ou de outra empresa é 404', async () => {
    const t = setup()
    const published = await t.createPublished()
    const report = await t.useCases.createPostReport!.execute({
      companyId: COMPANY,
      postId: published.id,
      input: { reason: 'spam aqui' },
    })
    const first = await t.useCases.resolvePostReport!.execute({ ...t.staff, id: report.id })
    expect(first.resolvedBy).toBe(ACTOR)
    t.clock.advanceMinutes(5)
    const second = await t.useCases.resolvePostReport!.execute({
      companyId: COMPANY,
      actorUserId: 'outro',
      id: report.id,
    })
    expect(second).toEqual(first)
    const attempts = [
      { ...t.staff, id: randomUUID() },
      { companyId: OTHER_COMPANY, actorUserId: ACTOR, id: report.id },
    ]
    for (const attempt of attempts) {
      await expect(t.useCases.resolvePostReport!.execute(attempt)).rejects.toMatchObject({
        code: CONTENT_ERROR_CODES.REPORT_NOT_FOUND,
        statusCode: 404,
      })
    }
  })

  it('openReportCount aparece na lista e no detalhe do painel (só abertas) e é 0 para post da equipe', async () => {
    const t = setup()
    const { companyId } = t.staff
    const popular = await t.createPublished('Popular')
    const quiet = await t.createPublished('Quieto')
    const staffPost = await t.useCases.createPost.execute({ companyId, input: { title: 'Da equipe' } })
    const reports = []
    for (const reason of ['motivo um', 'motivo dois', 'motivo tres']) {
      reports.push(await t.useCases.createPostReport!.execute({ companyId, postId: popular.id, input: { reason } }))
    }
    await t.useCases.resolvePostReport!.execute({ ...t.staff, id: reports[0]!.id })

    const list = await t.useCases.listPosts.execute({ companyId, origin: 'all' })
    const counts = Object.fromEntries(list.data.map((post) => [post.id, post.openReportCount]))
    expect(counts).toEqual({ [popular.id]: 2, [quiet.id]: 0, [staffPost.id]: 0 })
    expect((await t.useCases.getPost.execute({ companyId, id: popular.id })).openReportCount).toBe(2)
  })

  it('a lista do painel consulta as denúncias uma vez só (sem N+1)', async () => {
    const t = setup()
    for (const title of ['A', 'B', 'C']) await t.createPublished(title)
    let calls = 0
    const original = t.communityStore.countOpenReports.bind(t.communityStore)
    t.communityStore.countOpenReports = async (params) => {
      calls += 1
      return original(params)
    }
    await t.useCases.listPosts.execute({ companyId: COMPANY, origin: 'community' })
    expect(calls).toBe(1)
  })
})

describe('hooks e PII', () => {
  it('o payload de revisão e de denúncia só tem ids e enums, nunca nome, título nem corpo', async () => {
    const t = setup()
    const pending = await t.createPending()
    await t.useCases.approveCommunityPost!.execute({ ...t.staff, id: pending.id })
    await t.useCases.createPostReport!.execute({
      companyId: COMPANY,
      postId: pending.id,
      input: { reason: 'motivo qualquer' },
    })
    expect(Object.keys(t.reviewed[0]!).sort()).toEqual(
      [
        'actorUserId',
        'authorAccountId',
        'companyId',
        'decision',
        'postId',
        'statusAfter',
        'statusBefore',
        'target',
      ].sort(),
    )
    expect(Object.keys(t.reported[0]!).sort()).toEqual(['companyId', 'postId', 'reportId'])
    const payloads = JSON.stringify([t.reviewed, t.reported])
    for (const secret of [TITLE, DISPLAY_NAME, 'texto do relato', 'motivo qualquer']) {
      expect(payloads).not.toContain(secret)
    }
  })

  it('hook que falha não desfaz a decisão e o log não leva nome, título nem corpo', async () => {
    const t = setup({ failHooks: true })
    const pending = await t.createPending()
    const approved = await t.useCases.approveCommunityPost!.execute({ ...t.staff, id: pending.id })
    expect(approved.status).toBe(POST_STATUS.PUBLISHED)
    expect(t.logs).toHaveLength(1)
    expect(t.logs[0]?.meta).toEqual({ postId: pending.id, decision: 'approved', error: 'hook caiu' })
    expect(JSON.stringify(t.logs)).not.toContain(TITLE)
    expect(JSON.stringify(t.logs)).not.toContain(DISPLAY_NAME)
  })
})

describe('capacidade por ausência', () => {
  it('sem communityAuthor nenhum use case de moderação, configuração ou denúncia existe', () => {
    const { module } = buildTestModule()
    const names = [
      'approveCommunityPost',
      'rejectCommunityPost',
      'unpublishCommunityPost',
      'archiveCommunityPost',
      'moderateCommunityPostsInBulk',
      'getContentSettings',
      'updateContentSettings',
      'createPostReport',
      'listPostReports',
      'resolvePostReport',
    ] as const
    for (const name of names) expect(module.useCases[name]).toBeUndefined()
  })

  it('sem a comunidade, o painel segue sem denúncias (openReportCount 0)', async () => {
    const { module } = buildTestModule()
    const created = await module.useCases.createPost.execute({ companyId: COMPANY, input: { title: 'Normal' } })
    expect((await module.useCases.getPost.execute({ companyId: COMPANY, id: created.id })).openReportCount).toBe(0)
  })
})

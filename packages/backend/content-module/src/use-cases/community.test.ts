/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Posts da comunidade, lado do hóspede: dono, elegibilidade, limite diário, fotos, modos de
 * moderação e máquina de estados. A atomicidade do limite sob concorrência está em
 * `repositories/community.sql.test.ts` (precisa de Postgres real).
 */

import { describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'
import {
  CONTENT_ERROR_CODES,
  COMMUNITY_REVISION_STATE,
  POST_STATUS,
  type CommunityAuthorPort,
  type CommunityEligibility,
  type CommunityPostSubmittedEvent,
  type ContentImageStoragePort,
  type LoggerPort,
  type PostChangedEvent,
} from '@adatechnology/content-contracts'

import { buildTestModule } from '../testing/buildTestModule'
import type { CommunityAuthorContext } from './types/community.types'

const COMPANY = randomUUID()
const OTHER_COMPANY = randomUUID()
const HOUR_MS = 3_600_000

function author(accountId = 'account-a', companyId = COMPANY): CommunityAuthorContext {
  return { companyId, accountId, defaultDisplayName: 'Maria S.', referenceMonth: '2026-10' }
}

function imageStorage(): ContentImageStoragePort {
  return { upload: async ({ key }) => ({ key, url: `https://cdn.test/${key}` }) }
}

function setup(options: { moderation?: 'before' | 'after'; dailyLimit?: number; maxImages?: number } = {}) {
  const events: PostChangedEvent[] = []
  const submitted: CommunityPostSubmittedEvent[] = []
  const logs: { message: string; meta: unknown }[] = []
  const logger: LoggerPort = {
    debug: () => undefined,
    info: () => undefined,
    warn: () => undefined,
    error: (message, meta) => logs.push({ message, meta }),
  }
  let eligibility: CommunityEligibility = { eligible: true, referenceMonth: '2026-10' }
  let resolved: { companyId: string; accountId: string; defaultDisplayName: string } | undefined = {
    companyId: COMPANY,
    accountId: 'account-a',
    defaultDisplayName: 'Maria S.',
  }
  const port: CommunityAuthorPort = {
    resolveAuthor: async () => resolved,
    checkEligibility: async () => eligibility,
  }
  const built = buildTestModule({
    communityAuthor: port,
    imageStorage: imageStorage(),
    hooks: {
      onPostChanged: (event) => void events.push(event),
      onCommunityPostSubmitted: (event) => void submitted.push(event),
    },
  })
  built.communityStore.setSettings(COMPANY, {
    communityModeration: options.moderation ?? 'before',
    communityDailyLimit: options.dailyLimit ?? 3,
    maxImagesPerPost: options.maxImages ?? 12,
  })
  const useCases = built.module.useCases
  return {
    ...built,
    useCases,
    events,
    submitted,
    logs,
    logger,
    setEligibility: (value: CommunityEligibility) => void (eligibility = value),
    setSession: (value: typeof resolved) => void (resolved = value),
    async uploadPhoto(who = author()): Promise<string> {
      const result = await useCases.uploadCommunityImage!.execute({
        author: who,
        bytes: new Uint8Array([1, 2, 3]),
        mimeType: 'image/png',
      })
      return result.url
    },
    async createDraft(who = author(), title = 'Meu fim de semana') {
      return useCases.createCommunityPost!.execute({ author: who, input: { title, body: 'texto do relato' } })
    },
  }
}

describe('ResolveCommunityAuthor', () => {
  it('sem sessão é 401; inelegível é 403; elegível devolve o contexto', async () => {
    const t = setup()
    const resolve = t.useCases.resolveCommunityAuthor!
    t.setSession(undefined)
    await expect(resolve.execute({ headers: {} })).rejects.toMatchObject({
      code: CONTENT_ERROR_CODES.COMMUNITY_UNAUTHENTICATED,
      statusCode: 401,
    })
    t.setSession({ companyId: COMPANY, accountId: 'account-a', defaultDisplayName: 'Maria S.' })
    t.setEligibility({ eligible: false })
    await expect(resolve.execute({ headers: {} })).rejects.toMatchObject({
      code: CONTENT_ERROR_CODES.COMMUNITY_AUTHOR_NOT_ELIGIBLE,
      statusCode: 403,
    })
    t.setEligibility({ eligible: true, referenceMonth: '2026-10' })
    expect(await resolve.execute({ headers: {} })).toEqual(author())
  })

  it('a elegibilidade é conferida a cada chamada, não só na primeira', async () => {
    const t = setup()
    const resolve = t.useCases.resolveCommunityAuthor!
    await resolve.execute({ headers: {} })
    t.setEligibility({ eligible: false })
    await expect(resolve.execute({ headers: {} })).rejects.toMatchObject({ statusCode: 403 })
  })
})

describe('capacidade por ausência', () => {
  it('sem communityAuthor não existe nenhum use case de comunidade', () => {
    const { module } = buildTestModule()
    const keys = Object.keys(module.useCases)
    expect(module.useCases.createCommunityPost).toBeUndefined()
    expect(keys.filter((key) => /community/i.test(key))).toEqual([])
  })

  it('sem imageStorage não há upload da comunidade, mas o resto existe', () => {
    const { module } = buildTestModule({
      communityAuthor: { resolveAuthor: async () => undefined, checkEligibility: async () => ({ eligible: false }) },
    })
    expect(module.useCases.createCommunityPost).toBeDefined()
    expect(module.useCases.uploadCommunityImage).toBeUndefined()
  })
})

describe('dono', () => {
  it('outra conta e outra empresa recebem 404 em get, patch, submit e delete', async () => {
    const t = setup()
    const post = await t.createDraft()
    const intruders = [author('account-b'), author('account-a', OTHER_COMPANY)]
    for (const intruder of intruders) {
      const attempts = [
        () => t.useCases.getOwnCommunityPost!.execute({ author: intruder, id: post.id }),
        () => t.useCases.updateOwnCommunityPost!.execute({ author: intruder, id: post.id, input: { title: 'X' } }),
        () => t.useCases.submitCommunityPost!.execute({ author: intruder, id: post.id, termsAccepted: true }),
        () => t.useCases.deleteOwnCommunityPost!.execute({ author: intruder, id: post.id }),
      ]
      for (const attempt of attempts) {
        await expect(attempt()).rejects.toMatchObject({ code: CONTENT_ERROR_CODES.POST_NOT_FOUND, statusCode: 404 })
      }
    }
    expect((await t.store.findById({ companyId: COMPANY, id: post.id }))?.title).toBe('Meu fim de semana')
  })

  it('post da equipe não é visível pela comunidade (404)', async () => {
    const t = setup()
    const staff = await t.useCases.createPost.execute({ companyId: COMPANY, input: { title: 'Da equipe' } })
    await expect(t.useCases.getOwnCommunityPost!.execute({ author: author(), id: staff.id })).rejects.toMatchObject({
      statusCode: 404,
    })
  })

  it('a lista traz só os posts da conta, sem arquivados', async () => {
    const t = setup()
    const mine = await t.createDraft()
    const gone = await t.createDraft(author(), 'Outro')
    await t.createDraft(author('account-b'), 'De outra conta')
    await t.useCases.deleteOwnCommunityPost!.execute({ author: author(), id: gone.id })
    const list = await t.useCases.listOwnCommunityPosts!.execute({ author: author() })
    expect(list.data.map((post) => post.id)).toEqual([mine.id])
    expect(list.pagination.total).toBe(1)
  })
})

describe('criar', () => {
  it('rascunho da comunidade com nome padrão, capa na 1ª imagem e hook de mudança', async () => {
    const t = setup()
    const url = await t.uploadPhoto()
    const post = await t.useCases.createCommunityPost!.execute({
      author: author(),
      input: { title: 'Fim de semana', body: `Foi ótimo\n\n![vista](${url})` },
    })
    expect(post.status).toBe(POST_STATUS.DRAFT)
    expect(post.displayName).toBe('Maria S.')
    expect(post.coverImageUrl).toBe(url)
    expect(t.events.map((event) => event.type)).toEqual(['created'])
    const named = await t.useCases.createCommunityPost!.execute({
      author: author(),
      input: { title: 'Outro', body: '', displayName: 'Mari' },
    })
    expect(named.displayName).toBe('Mari')
  })

  it.each(['a@b.com', '11999998888', 'http://x'])('nome exibido %s é recusado', async (displayName) => {
    const t = setup()
    await expect(
      t.useCases.createCommunityPost!.execute({ author: author(), input: { title: 'T', body: '', displayName } }),
    ).rejects.toThrow()
    expect(t.store.rows).toHaveLength(0)
  })
})

describe('limite diário (janela móvel de 24 h)', () => {
  it('3 passam, o 4º é 429 com retryAfterSeconds', async () => {
    const t = setup()
    for (let index = 0; index < 3; index += 1) {
      await t.createDraft(author(), `Post ${index}`)
      t.clock.advanceMinutes(60)
    }
    await expect(t.createDraft(author(), 'Quarto')).rejects.toMatchObject({
      code: CONTENT_ERROR_CODES.COMMUNITY_DAILY_LIMIT,
      statusCode: 429,
      publicDetails: { limit: 3, retryAfterSeconds: 21 * 3600 },
    })
  })

  it('excluir e criar de novo continua 429: o arquivado conta', async () => {
    const t = setup({ dailyLimit: 1 })
    const post = await t.createDraft()
    await t.useCases.deleteOwnCommunityPost!.execute({ author: author(), id: post.id })
    await expect(t.createDraft()).rejects.toMatchObject({ statusCode: 429 })
  })

  it('o limite é por conta e por empresa', async () => {
    const t = setup({ dailyLimit: 1 })
    await t.createDraft()
    await expect(t.createDraft(author('account-b'))).resolves.toBeDefined()
    await expect(t.createDraft(author('account-a', OTHER_COMPANY))).resolves.toBeDefined()
  })

  it('até 24 h menos 1 s ainda é 429; 24 h + 1 s depois do mais antigo, criar volta a funcionar', async () => {
    const t = setup({ dailyLimit: 1 })
    const start = Date.parse('2026-11-20T12:00:00.000Z')
    await t.createDraft()
    t.clock.set(new Date(start + 24 * HOUR_MS - 1000).toISOString())
    await expect(t.createDraft()).rejects.toMatchObject({ statusCode: 429, publicDetails: { retryAfterSeconds: 1 } })
    t.clock.set(new Date(start + 24 * HOUR_MS + 1000).toISOString())
    await expect(t.createDraft()).resolves.toBeDefined()
  })
})

describe('enviar', () => {
  it('termsAccepted false ou ausente é 422 e nada muda', async () => {
    const t = setup()
    const post = await t.createDraft()
    for (const termsAccepted of [false, undefined]) {
      await expect(
        t.useCases.submitCommunityPost!.execute({ author: author(), id: post.id, termsAccepted }),
      ).rejects.toMatchObject({ code: CONTENT_ERROR_CODES.COMMUNITY_TERMS_REQUIRED, statusCode: 422 })
    }
    const row = await t.store.findById({ companyId: COMPANY, id: post.id })
    expect(row?.status).toBe(POST_STATUS.DRAFT)
    expect(row?.termsAcceptedAt).toBeNull()
    expect(t.submitted).toHaveLength(0)
  })

  it('before: vai para pending_review, grava aceite, envio e mês de referência', async () => {
    const t = setup({ moderation: 'before' })
    const post = await t.createDraft()
    const sent = await t.useCases.submitCommunityPost!.execute({ author: author(), id: post.id, termsAccepted: true })
    expect(sent.status).toBe(POST_STATUS.PENDING_REVIEW)
    const row = await t.store.findById({ companyId: COMPANY, id: post.id })
    expect(row?.termsAcceptedAt).toEqual(t.clock.now())
    expect(row?.submittedAt).toEqual(t.clock.now())
    expect(row?.authorReferenceMonth).toBe('2026-10')
    expect(t.submitted).toEqual([
      {
        companyId: COMPANY,
        postId: post.id,
        authorAccountId: 'account-a',
        kind: 'new',
        moderation: 'before',
        termsVersion: '2',
      },
    ])
  })

  it('after: publica de imediato; reenviar um recusado volta para pending_review', async () => {
    const t = setup({ moderation: 'after' })
    const post = await t.createDraft()
    const sent = await t.useCases.submitCommunityPost!.execute({ author: author(), id: post.id, termsAccepted: true })
    expect(sent.status).toBe(POST_STATUS.PUBLISHED)
    expect(sent.publishedAt).toBe(t.clock.now().toISOString())
    expect((await t.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: sent.slug })).title).toBe(
      'Meu fim de semana',
    )

    const second = await t.createDraft(author(), 'Segundo')
    await t.store.update({
      companyId: COMPANY,
      id: second.id,
      values: { status: POST_STATUS.REJECTED, reviewNote: 'ajuste' },
    })
    const resent = await t.useCases.submitCommunityPost!.execute({
      author: author(),
      id: second.id,
      termsAccepted: true,
    })
    expect(resent.status).toBe(POST_STATUS.PENDING_REVIEW)
    expect(resent.reviewNote).toBeNull()
  })
})

describe('máquina de estados: células 409 do hóspede', () => {
  const cells: { from: string; action: string }[] = [
    { from: POST_STATUS.PENDING_REVIEW, action: 'submit' },
    { from: POST_STATUS.PUBLISHED, action: 'submit' },
  ]

  it.each(cells)('$action em $from é 409 INVALID_TRANSITION', async ({ from }) => {
    const t = setup()
    const post = await t.createDraft()
    await t.store.update({ companyId: COMPANY, id: post.id, values: { status: from, publishedAt: t.clock.now() } })
    await expect(
      t.useCases.submitCommunityPost!.execute({ author: author(), id: post.id, termsAccepted: true }),
    ).rejects.toMatchObject({
      code: CONTENT_ERROR_CODES.INVALID_TRANSITION,
      statusCode: 409,
      publicDetails: { from, action: 'submit' },
    })
  })

  it('arquivado é 404 em tudo', async () => {
    const t = setup()
    const post = await t.createDraft()
    await t.useCases.deleteOwnCommunityPost!.execute({ author: author(), id: post.id })
    const attempts = [
      () => t.useCases.getOwnCommunityPost!.execute({ author: author(), id: post.id }),
      () => t.useCases.updateOwnCommunityPost!.execute({ author: author(), id: post.id, input: { title: 'X' } }),
      () => t.useCases.submitCommunityPost!.execute({ author: author(), id: post.id, termsAccepted: true }),
      () => t.useCases.deleteOwnCommunityPost!.execute({ author: author(), id: post.id }),
    ]
    for (const attempt of attempts) await expect(attempt()).rejects.toMatchObject({ statusCode: 404 })
  })
})

describe('editar', () => {
  it('rascunho, em análise e recusado mantêm o status e editam o texto vivo', async () => {
    const t = setup()
    for (const status of [POST_STATUS.DRAFT, POST_STATUS.PENDING_REVIEW, POST_STATUS.REJECTED]) {
      const post = await t.createDraft(author(), `Post ${status}`)
      await t.store.update({ companyId: COMPANY, id: post.id, values: { status } })
      const edited = await t.useCases.updateOwnCommunityPost!.execute({
        author: author(),
        id: post.id,
        input: { title: 'Novo título', excerpt: 'resumo' },
      })
      expect(edited.status).toBe(status)
      expect(edited.title).toBe('Novo título')
      expect(edited.excerpt).toBe('resumo')
    }
    expect(t.submitted).toHaveLength(0)
  })

  it('publicado + before: vira revisão pendente e o público continua lendo o texto antigo', async () => {
    const t = setup({ moderation: 'before' })
    const post = await t.createDraft()
    await t.store.update({
      companyId: COMPANY,
      id: post.id,
      values: { status: POST_STATUS.PUBLISHED, publishedAt: new Date('2026-11-01T00:00:00.000Z') },
    })
    const edited = await t.useCases.updateOwnCommunityPost!.execute({
      author: author(),
      id: post.id,
      input: { title: 'Título revisado', body: 'texto revisado' },
    })
    expect(edited.title).toBe('Meu fim de semana')
    expect(edited.pendingRevision).toMatchObject({
      title: 'Título revisado',
      body: 'texto revisado',
      state: COMMUNITY_REVISION_STATE.PENDING,
    })
    const publicPost = await t.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: post.slug })
    expect(publicPost.title).toBe('Meu fim de semana')
    expect(publicPost.body).toBe('texto do relato')
    expect(t.submitted).toEqual([
      { companyId: COMPANY, postId: post.id, authorAccountId: 'account-a', kind: 'revision', moderation: 'before' },
    ])

    // Segunda edição parcial parte da revisão aberta, não do texto vivo.
    const again = await t.useCases.updateOwnCommunityPost!.execute({
      author: author(),
      id: post.id,
      input: { body: 'texto de novo' },
    })
    expect(again.pendingRevision).toMatchObject({ title: 'Título revisado', body: 'texto de novo' })
  })

  it('publicado + after: edita o texto vivo e avisa a equipe', async () => {
    const t = setup({ moderation: 'after' })
    const post = await t.createDraft()
    await t.store.update({
      companyId: COMPANY,
      id: post.id,
      values: { status: POST_STATUS.PUBLISHED, publishedAt: new Date('2026-11-01T00:00:00.000Z') },
    })
    const edited = await t.useCases.updateOwnCommunityPost!.execute({
      author: author(),
      id: post.id,
      input: { title: 'Ao vivo' },
    })
    expect(edited.title).toBe('Ao vivo')
    expect(edited.pendingRevision).toBeNull()
    expect(t.submitted.map((event) => event.kind)).toEqual(['revision'])
    expect(t.submitted[0]?.moderation).toBe('after')
  })
})

describe('fotos do corpo', () => {
  it('13 fotos com limite 12 é 422 TOO_MANY_IMAGES', async () => {
    const t = setup({ maxImages: 12, dailyLimit: 50 })
    const urls: string[] = []
    for (let index = 0; index < 13; index += 1) urls.push(await t.uploadPhoto())
    const body = urls.map((url) => `![f](${url})`).join('\n\n')
    await expect(
      t.useCases.createCommunityPost!.execute({ author: author(), input: { title: 'T', body } }),
    ).rejects.toMatchObject({
      code: CONTENT_ERROR_CODES.COMMUNITY_TOO_MANY_IMAGES,
      statusCode: 422,
      publicDetails: { max: 12 },
    })
  })

  it('URL externa é 422 IMAGE_NOT_ALLOWED, na criação e na edição', async () => {
    const t = setup()
    const body = '![x](https://tracker.example/pixel.png)'
    await expect(
      t.useCases.createCommunityPost!.execute({ author: author(), input: { title: 'T', body } }),
    ).rejects.toMatchObject({
      code: CONTENT_ERROR_CODES.COMMUNITY_IMAGE_NOT_ALLOWED,
      statusCode: 422,
    })
    const post = await t.createDraft()
    await expect(
      t.useCases.updateOwnCommunityPost!.execute({ author: author(), id: post.id, input: { body } }),
    ).rejects.toMatchObject({ code: CONTENT_ERROR_CODES.COMMUNITY_IMAGE_NOT_ALLOWED })
  })

  it('URL de upload de outra conta ou de outra empresa é 422', async () => {
    const t = setup()
    const foreign = await t.uploadPhoto(author('account-b'))
    const otherCompany = await t.uploadPhoto(author('account-a', OTHER_COMPANY))
    for (const url of [foreign, otherCompany]) {
      await expect(
        t.useCases.createCommunityPost!.execute({ author: author(), input: { title: 'T', body: `![f](${url})` } }),
      ).rejects.toMatchObject({ code: CONTENT_ERROR_CODES.COMMUNITY_IMAGE_NOT_ALLOWED })
    }
  })

  it('foto em figura e em galeria também é conferida', async () => {
    const t = setup()
    const own = await t.uploadPhoto()
    const created = await t.useCases.createCommunityPost!.execute({
      author: author(),
      input: { title: 'Ok', body: `![f](${own})` },
    })
    expect(created.coverImageUrl).toBe(own)
    await expect(
      t.useCases.updateOwnCommunityPost!.execute({
        author: author(),
        id: created.id,
        input: { body: `![a](${own})\n\n![b](https://evil.example/x.png)` },
      }),
    ).rejects.toMatchObject({ statusCode: 422 })
  })
})

describe('upload da comunidade', () => {
  it('chave por empresa, registro em community_images e teto de 24 h (limite × fotos por post)', async () => {
    const t = setup({ dailyLimit: 1, maxImages: 2 })
    const first = await t.useCases.uploadCommunityImage!.execute({
      author: author(),
      bytes: new Uint8Array([1]),
      mimeType: 'image/jpeg',
    })
    expect(first.key).toMatch(new RegExp(`^content/community/${COMPANY}/[0-9a-f-]{36}\\.jpg$`))
    expect(t.communityStore.images).toHaveLength(1)
    await t.uploadPhoto()
    await expect(t.uploadPhoto()).rejects.toMatchObject({ statusCode: 429 })
    expect(t.communityStore.images).toHaveLength(2)
    t.clock.advanceMinutes(24 * 60 + 1)
    await expect(t.uploadPhoto()).resolves.toContain('https://cdn.test/')
  })

  it('formato inválido é recusado antes de gravar o registro', async () => {
    const t = setup()
    await expect(
      t.useCases.uploadCommunityImage!.execute({
        author: author(),
        bytes: new Uint8Array([1]),
        mimeType: 'image/svg+xml',
      }),
    ).rejects.toMatchObject({ statusCode: 400 })
    expect(t.communityStore.images).toHaveLength(0)
  })
})

describe('excluir', () => {
  it('arquiva anonimizado, reserva o slug e some da visão do autor', async () => {
    const t = setup()
    const url = await t.uploadPhoto()
    const post = await t.useCases.createCommunityPost!.execute({
      author: author(),
      input: { title: 'Segredo', body: `![f](${url})`, excerpt: 'resumo' },
    })
    await t.useCases.deleteOwnCommunityPost!.execute({ author: author(), id: post.id })
    const row = await t.store.findById({ companyId: COMPANY, id: post.id })
    expect(row).toMatchObject({
      status: POST_STATUS.ARCHIVED,
      title: '—',
      body: '',
      excerpt: null,
      coverImageUrl: null,
      authorDisplayName: null,
      pendingRevision: null,
      reviewNote: null,
      authorAccountId: 'account-a',
      slug: post.slug,
    })
    expect(t.events.at(-1)?.type).toBe('archived')
    await expect(t.useCases.getOwnCommunityPost!.execute({ author: author(), id: post.id })).rejects.toMatchObject({
      statusCode: 404,
    })
    expect((await t.createDraft(author(), 'Segredo')).slug).not.toBe(post.slug)
  })
})

describe('PII nos hooks e no log', () => {
  it('payload do hook e meta do logger só têm ids e enums', async () => {
    const t = setup()
    const secret = { title: 'Titulo-sigiloso', body: 'corpo-sigiloso', displayName: 'Nome-sigiloso' }
    const post = await t.useCases.createCommunityPost!.execute({ author: author(), input: secret })
    await t.useCases.submitCommunityPost!.execute({ author: author(), id: post.id, termsAccepted: true })
    const serialized = JSON.stringify(t.submitted)
    for (const value of Object.values(secret)) expect(serialized).not.toContain(value)
    expect(Object.keys(t.submitted[0] ?? {}).sort()).toEqual(
      ['authorAccountId', 'companyId', 'kind', 'moderation', 'postId', 'termsVersion'].sort(),
    )
    expect(t.logs).toHaveLength(0)
  })

  it('hook que falha é logado só com ids e não desfaz o envio', async () => {
    const logs: { message: string; meta: unknown }[] = []
    const { createContentModule } = await import('../ContentModule')
    const { createInMemoryPostStore } = await import('../testing/inMemoryPostStore')
    const { createInMemoryCommunityStore } = await import('../testing/inMemoryCommunityStore')
    const { createInMemoryRecurrenceStore } = await import('../testing/inMemoryRecurrenceStore')
    const store = createInMemoryPostStore()
    const module = createContentModule({
      hooks: {
        onCommunityPostSubmitted: () => {
          throw new Error('hook caiu')
        },
      },
      providers: {
        postStore: store,
        recurrenceStore: createInMemoryRecurrenceStore(),
        communityStore: createInMemoryCommunityStore(store),
        communityAuthor: { resolveAuthor: async () => undefined, checkEligibility: async () => ({ eligible: true }) },
        logger: {
          debug: () => undefined,
          info: () => undefined,
          warn: () => undefined,
          error: (message, meta) => void logs.push({ message, meta }),
        },
      },
    })
    const post = await module.useCases.createCommunityPost!.execute({
      author: author(),
      input: { title: 'Titulo-sigiloso', body: 'corpo-sigiloso' },
    })
    const sent = await module.useCases.submitCommunityPost!.execute({
      author: author(),
      id: post.id,
      termsAccepted: true,
    })
    expect(sent.status).toBe(POST_STATUS.PENDING_REVIEW)
    expect(logs).toHaveLength(1)
    expect(Object.keys(logs[0]?.meta as object).sort()).toEqual(['error', 'kind', 'postId'])
    expect(JSON.stringify(logs)).not.toContain('sigiloso')
  })
})

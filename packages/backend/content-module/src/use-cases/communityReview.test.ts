/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Correções da revisão da comunidade: revisão do autor, arquivar pela via da equipe, escrita condicional,
 * aviso único, elegibilidade só para escrever, versão dos termos, sitemap e teto de fotos sob concorrência.
 */

import { describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'
import {
  COMMUNITY_REVISION_STATE,
  CONTENT_ERROR_CODES,
  POST_STATUS,
  type CommunityPostReviewedEvent,
  type CommunityPostSubmittedEvent,
  type CommunityEligibility,
  type ContentModuleConfig,
} from '@adatechnology/content-contracts'

import { buildTestModule } from '../testing/buildTestModule'
import type { CommunityAuthorContext } from './types/community.types'

const COMPANY = randomUUID()
const ACTOR = 'staff-user-1'
const AUTHOR: CommunityAuthorContext = { companyId: COMPANY, accountId: 'account-a', defaultDisplayName: 'Maria S.' }

function setup(options: { moderation?: 'before' | 'after'; config?: ContentModuleConfig } = {}) {
  const submitted: CommunityPostSubmittedEvent[] = []
  const reviewed: CommunityPostReviewedEvent[] = []
  let eligibility: CommunityEligibility = { eligible: true }
  const built = buildTestModule({
    ...(options.config ? { config: options.config } : {}),
    communityAuthor: {
      resolveAuthor: async () => ({ companyId: COMPANY, accountId: 'account-a', defaultDisplayName: 'Maria S.' }),
      checkEligibility: async () => eligibility,
    },
    imageStorage: { upload: async ({ key }) => ({ key, url: `https://cdn.test/${key}` }) },
    hooks: {
      onCommunityPostSubmitted: (event) => void submitted.push(event),
      onCommunityPostReviewed: (event) => void reviewed.push(event),
    },
  })
  built.communityStore.setSettings(COMPANY, { communityModeration: options.moderation ?? 'before' })
  const { useCases } = built.module
  const staff = { companyId: COMPANY, actorUserId: ACTOR }
  return {
    ...built,
    useCases,
    submitted,
    reviewed,
    staff,
    setEligibility: (value: CommunityEligibility) => void (eligibility = value),
    async createPublished(title = 'Titulo ao vivo') {
      const draft = await useCases.createCommunityPost!.execute({
        author: AUTHOR,
        input: { title, body: 'texto ao vivo' },
      })
      const sent = await useCases.submitCommunityPost!.execute({ author: AUTHOR, id: draft.id, termsAccepted: true })
      if (sent.status !== POST_STATUS.PUBLISHED)
        await useCases.approveCommunityPost!.execute({ ...staff, id: draft.id })
      return draft
    },
  }
}

describe('revisão do autor', () => {
  it('a nova edição parte da revisão recusada, não do texto no ar, e limpa a nota antiga', async () => {
    const t = setup()
    const post = await t.createPublished()
    const edit = (input: object) => t.useCases.updateOwnCommunityPost!.execute({ author: AUTHOR, id: post.id, input })
    await edit({ title: 'Titulo revisado', body: 'corpo revisado' })
    await t.useCases.rejectCommunityPost!.execute({ ...t.staff, id: post.id, input: { note: 'ajuste a foto' } })

    const second = await edit({ body: 'corpo revisado de novo' })

    expect(second.pendingRevision).toMatchObject({
      title: 'Titulo revisado',
      body: 'corpo revisado de novo',
      state: COMMUNITY_REVISION_STATE.PENDING,
    })
    expect(second.reviewNote).toBeNull()
  })

  it('avisa a equipe da revisão uma vez só enquanto ela está na fila; recusada e reeditada avisa de novo', async () => {
    const t = setup()
    const post = await t.createPublished()
    const edit = (body: string) =>
      t.useCases.updateOwnCommunityPost!.execute({ author: AUTHOR, id: post.id, input: { body } })
    const revisions = () => t.submitted.filter((event) => event.kind === 'revision').length

    await edit('um')
    await edit('dois')
    expect(revisions()).toBe(1)
    await t.useCases.rejectCommunityPost!.execute({ ...t.staff, id: post.id, input: { note: 'ajuste' } })
    await edit('tres')
    expect(revisions()).toBe(2)
  })

  it('edição ao vivo (moderação after) descarta revisão esquecida', async () => {
    const t = setup({ moderation: 'after' })
    const post = await t.createPublished()
    const row = t.store.rows.find((candidate) => candidate.id === post.id)!
    row.pendingRevision = {
      title: 'velho',
      excerpt: null,
      body: 'velho',
      state: COMMUNITY_REVISION_STATE.PENDING,
      submittedAt: '2026-11-01T00:00:00.000Z',
    }

    const updated = await t.useCases.updateOwnCommunityPost!.execute({
      author: AUTHOR,
      id: post.id,
      input: { body: 'novo' },
    })

    expect(updated.pendingRevision).toBeNull()
    expect(updated.body).toBe('novo')
  })
})

describe('arquivar post da comunidade pelo painel geral', () => {
  it('segue o caminho da comunidade: limpa a revisão, avisa o autor e sai da contagem de pendentes', async () => {
    const t = setup()
    const post = await t.createPublished()
    await t.useCases.updateOwnCommunityPost!.execute({ author: AUTHOR, id: post.id, input: { body: 'edição' } })
    expect((await t.useCases.countPosts.execute({ companyId: COMPANY })).pendingReview).toBe(1)

    const archived = await t.useCases.archivePost.execute({ companyId: COMPANY, id: post.id, actorUserId: ACTOR })

    expect(archived.status).toBe(POST_STATUS.ARCHIVED)
    const row = t.store.rows.find((candidate) => candidate.id === post.id)!
    expect(row.pendingRevision).toBeNull()
    expect(t.reviewed.at(-1)).toMatchObject({ decision: 'archived', actorUserId: ACTOR, postId: post.id })
    expect((await t.useCases.countPosts.execute({ companyId: COMPANY })).pendingReview).toBe(0)
  })

  it('credencial sem usuário não arquiva post da comunidade (403)', async () => {
    const t = setup()
    const post = await t.createPublished()
    await expect(t.useCases.archivePost.execute({ companyId: COMPANY, id: post.id })).rejects.toMatchObject({
      code: CONTENT_ERROR_CODES.ACTOR_REQUIRED,
      statusCode: 403,
    })
  })
})

describe('escrita condicional', () => {
  it('aprovar com o updatedAt que a equipe leu depois de o autor editar é 409 e não publica o texto não visto', async () => {
    const t = setup()
    const draft = await t.useCases.createCommunityPost!.execute({
      author: AUTHOR,
      input: { title: 'Relato', body: 'texto bom' },
    })
    const submitted = await t.useCases.submitCommunityPost!.execute({
      author: AUTHOR,
      id: draft.id,
      termsAccepted: true,
    })
    const seenByStaff = submitted.updatedAt

    await t.useCases.updateOwnCommunityPost!.execute({ author: AUTHOR, id: draft.id, input: { body: 'texto trocado' } })

    await expect(
      t.useCases.approveCommunityPost!.execute({ ...t.staff, id: draft.id, expectedUpdatedAt: seenByStaff }),
    ).rejects.toMatchObject({ code: CONTENT_ERROR_CODES.POST_STATE_CHANGED, statusCode: 409 })
    expect(t.store.rows.find((row) => row.id === draft.id)?.status).toBe(POST_STATUS.PENDING_REVIEW)

    const fresh = await t.useCases.getOwnCommunityPost!.execute({ author: AUTHOR, id: draft.id })
    const approved = await t.useCases.approveCommunityPost!.execute({
      ...t.staff,
      id: draft.id,
      expectedUpdatedAt: fresh.updatedAt,
    })
    expect(approved.status).toBe(POST_STATUS.PUBLISHED)
  })

  it('recusar e o lote respeitam o updatedAt esperado; id sem entrada decide sem a checagem', async () => {
    const t = setup()
    const first = await t.useCases.createCommunityPost!.execute({ author: AUTHOR, input: { title: 'Um', body: 'a' } })
    const second = await t.useCases.createCommunityPost!.execute({
      author: AUTHOR,
      input: { title: 'Dois', body: 'b' },
    })
    for (const post of [first, second]) {
      await t.useCases.submitCommunityPost!.execute({ author: AUTHOR, id: post.id, termsAccepted: true })
    }
    const stale = '2020-01-01T00:00:00.000Z'

    await expect(
      t.useCases.rejectCommunityPost!.execute({
        ...t.staff,
        id: first.id,
        input: { note: 'x', expectedUpdatedAt: stale },
      }),
    ).rejects.toMatchObject({ code: CONTENT_ERROR_CODES.POST_STATE_CHANGED })

    const result = await t.useCases.moderateCommunityPostsInBulk!.execute({
      companyId: COMPANY,
      actorUserId: ACTOR,
      input: { action: 'approve', ids: [first.id, second.id], expectedUpdatedAt: { [first.id]: stale } },
    })
    expect(result.succeeded).toEqual([second.id])
    expect(result.failed).toEqual([
      { id: first.id, code: CONTENT_ERROR_CODES.POST_STATE_CHANGED, message: expect.any(String) as unknown as string },
    ])
  })

  it('o autor que perde a corrida para a equipe recebe 409 em vez de sobrescrever a decisão', async () => {
    const t = setup()
    const draft = await t.useCases.createCommunityPost!.execute({
      author: AUTHOR,
      input: { title: 'Relato', body: 'texto' },
    })
    const findById = t.store.findById.bind(t.store)
    t.store.findById = async (params) => {
      const row = await findById(params)
      await t.store.update({ ...params, values: { title: 'mexido por outra requisição' } })
      return row
    }
    await expect(
      t.useCases.submitCommunityPost!.execute({ author: AUTHOR, id: draft.id, termsAccepted: true }),
    ).rejects.toMatchObject({ code: CONTENT_ERROR_CODES.POST_STATE_CHANGED, statusCode: 409 })
    expect(t.store.rows.find((row) => row.id === draft.id)?.status).toBe(POST_STATUS.DRAFT)
  })
})

describe('elegibilidade só para escrever', () => {
  it('quem perdeu a elegibilidade ainda lista, lê e exclui as próprias histórias, mas não escreve', async () => {
    const t = setup()
    const post = await t.createPublished()
    t.setEligibility({ eligible: false })
    const { resolveCommunityAuthor, listOwnCommunityPosts, deleteOwnCommunityPost } = t.useCases

    await expect(resolveCommunityAuthor!.execute({ headers: {} })).rejects.toMatchObject({ statusCode: 403 })
    const session = await resolveCommunityAuthor!.resolveSession({ headers: {} })
    expect(session).toEqual(AUTHOR)
    expect((await listOwnCommunityPosts!.execute({ author: session })).data).toHaveLength(1)
    await deleteOwnCommunityPost!.execute({ author: session, id: post.id })
    expect((await listOwnCommunityPosts!.execute({ author: session })).data).toHaveLength(0)
  })
})

describe('versão dos termos', () => {
  it('grava a versão configurada no envio e a entrega no hook; sem configuração vale 2', async () => {
    const configured = setup({ config: { termsVersion: '7' } })
    const draft = await configured.createPublished()
    expect(configured.store.rows.find((row) => row.id === draft.id)?.termsVersion).toBe('7')
    expect(configured.submitted[0]?.termsVersion).toBe('7')

    const standard = setup()
    const other = await standard.createPublished()
    expect(standard.store.rows.find((row) => row.id === other.id)?.termsVersion).toBe('2')
  })
})

describe('sitemap', () => {
  it('lista posts da equipe e da comunidade', async () => {
    const t = setup({ config: { feed: { siteUrl: 'https://site.test', title: 'Blog' } } })
    const community = await t.createPublished()
    const staff = await t.useCases.createPost.execute({ companyId: COMPANY, input: { title: 'Da equipe' } })
    await t.useCases.publishPost.execute({ companyId: COMPANY, id: staff.id })

    const entries = await t.useCases.listSitemapEntries!.execute({ companyId: COMPANY })

    expect(entries).toHaveLength(2)
    expect(entries.map((entry) => entry.loc)).toEqual(expect.arrayContaining([expect.stringContaining(community.slug)]))
  })
})

describe('teto de fotos', () => {
  it('uploads em paralelo não passam do teto de 24 h', async () => {
    const t = setup()
    t.communityStore.setSettings(COMPANY, { communityDailyLimit: 1, maxImagesPerPost: 2 })
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        t.useCases.uploadCommunityImage!.execute({
          author: AUTHOR,
          bytes: new Uint8Array([1, 2, 3]),
          mimeType: 'image/png',
        }),
      ),
    )
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(2)
    expect(t.communityStore.images).toHaveLength(2)
  })
})

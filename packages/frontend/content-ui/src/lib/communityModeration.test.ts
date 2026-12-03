/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import { CONTENT_ERROR_CODES, type BulkModerationResult } from '@adatechnology/content-contracts'

import { resolveContentMessages } from '../locales'
import type { ContentAdminApi } from '../providers/types'
import { summarizeBulkResult, pluralMessage } from './bulkSummary'
import { communityErrorMessage, retryAfterHours } from './communityAuthor'
import { canSubmitCommunityPost, getCommunityPostView } from './communityStatus'
import { DEFAULT_LIST_STATE, parseListUrlState, serializeListUrlState } from './listUrlState'
import { getModerationActions, hasCommunityModeration, isNoteValid } from './moderation'

const ptBR = { messages: resolveContentMessages('pt-BR'), locale: 'pt-BR' }

describe('estado do post do hóspede', () => {
  it('recusado mostra a nota da equipe; os demais não', () => {
    const rejected = getCommunityPostView({
      status: 'rejected',
      reviewNote: 'Foto de terceiros',
      pendingRevision: null,
    })
    expect(rejected.statusLabelKey).toBe('communityStatusRejected')
    expect(rejected.reviewNote).toBe('Foto de terceiros')
    const draft = getCommunityPostView({ status: 'draft', reviewNote: 'velha', pendingRevision: null })
    expect(draft.reviewNote).toBeNull()
    expect(draft.revision).toBeUndefined()
  })

  it('edição de publicado: pendente ou recusada com a nota', () => {
    const revision = { title: 'T', excerpt: null, body: 'B', submittedAt: '2026-12-01T10:00:00.000Z' }
    const pending = getCommunityPostView({
      status: 'published',
      reviewNote: null,
      pendingRevision: { ...revision, state: 'pending' },
    })
    expect(pending.revision).toEqual({ state: 'pending', note: null })
    const rejected = getCommunityPostView({
      status: 'published',
      reviewNote: 'Sem fotos nítidas',
      pendingRevision: { ...revision, state: 'rejected' },
    })
    expect(rejected.revision).toEqual({ state: 'rejected', note: 'Sem fotos nítidas' })
    expect(rejected.reviewNote).toBeNull()
  })

  it('só rascunho e recusado podem ser enviados', () => {
    expect(['draft', 'rejected'].every((status) => canSubmitCommunityPost(status as 'draft'))).toBe(true)
    expect(canSubmitCommunityPost('pending_review')).toBe(false)
    expect(canSubmitCommunityPost('published')).toBe(false)
  })
})

describe('erros da área do hóspede', () => {
  it('mapeia cada código para a mensagem', () => {
    const key = (code: string, extra: object = {}) => communityErrorMessage({ code, ...extra }).key
    expect(key(CONTENT_ERROR_CODES.COMMUNITY_AUTHOR_NOT_ELIGIBLE)).toBe('communityErrorNotEligible')
    expect(key(CONTENT_ERROR_CODES.COMMUNITY_IMAGE_NOT_ALLOWED)).toBe('communityErrorImageNotAllowed')
    expect(key(CONTENT_ERROR_CODES.INVALID_TRANSITION)).toBe('communityErrorInvalidTransition')
    expect(key(CONTENT_ERROR_CODES.COMMUNITY_TERMS_REQUIRED)).toBe('communityErrorTermsRequired')
    expect(key('OUTRO')).toBe('communityErrorGeneric')
    expect(communityErrorMessage(undefined).key).toBe('communityErrorGeneric')
    expect(communityErrorMessage({ statusCode: 403 }).key).toBe('communityErrorNotEligible')
  })

  it('limite diário traz as horas; sem o tempo cai na mensagem sem horas', () => {
    const withTime = communityErrorMessage({
      code: CONTENT_ERROR_CODES.COMMUNITY_DAILY_LIMIT,
      publicDetails: { limit: 3, retryAfterSeconds: 7201 },
    })
    expect(withTime).toEqual({ key: 'communityErrorDailyLimit', values: { hours: 3 } })
    expect(communityErrorMessage({ statusCode: 429 }).key).toBe('communityErrorDailyLimitNoTime')
  })

  it('fotos demais leva o máximo; sem ele, mensagem genérica', () => {
    const error = { code: CONTENT_ERROR_CODES.COMMUNITY_TOO_MANY_IMAGES, publicDetails: { max: 12 } }
    expect(communityErrorMessage(error)).toEqual({ key: 'communityErrorTooManyImages', values: { max: 12 } })
    expect(communityErrorMessage({ code: CONTENT_ERROR_CODES.COMMUNITY_TOO_MANY_IMAGES }).key).toBe(
      'communityErrorGeneric',
    )
  })

  it('arredonda as horas para cima, no mínimo 1', () => {
    expect(retryAfterHours(1)).toBe(1)
    expect(retryAfterHours(3600)).toBe(1)
    expect(retryAfterHours(3601)).toBe(2)
    expect(retryAfterHours(0)).toBe(1)
  })
})

describe('resumo do lote', () => {
  const result = (ids: string[], failed: { id: string; code: string; message: string }[]): BulkModerationResult => ({
    succeeded: ids,
    failed,
  })

  it('"3 aprovados, 1 falhou: motivo"', () => {
    const summary = summarizeBulkResult(
      result(['a', 'b', 'c'], [{ id: 'd', code: 'X', message: 'Post não encontrado.' }]),
      'approve',
      ptBR,
    )
    expect(summary).toBe('3 aprovados, 1 falhou: Post não encontrado.')
  })

  it('singular, plural e motivo repetido uma vez só', () => {
    expect(summarizeBulkResult(result(['a'], []), 'archive', ptBR)).toBe('1 arquivado')
    const failed = [
      { id: 'a', code: 'X', message: 'Estado inválido.' },
      { id: 'b', code: 'X', message: 'Estado inválido.' },
    ]
    expect(summarizeBulkResult(result([], failed), 'reject', ptBR)).toBe('2 falharam: Estado inválido.')
  })

  it('com títulos, lista cada post que falhou pelo nome', () => {
    const failed = [
      { id: 'a', code: 'X', message: 'Estado inválido.' },
      { id: 'b', code: 'X', message: 'Estado inválido.' },
      { id: 'z', code: 'X', message: 'Sumiu.' },
    ]
    const summary = summarizeBulkResult(result(['c'], failed), 'reject', ptBR, { a: 'Trilha do rio', b: 'Pôr do sol' })
    expect(summary).toBe(
      '1 recusado, 3 falharam: Trilha do rio: Estado inválido.; Pôr do sol: Estado inválido.; Sumiu.',
    )
  })

  it('escolhe a forma pelo idioma', () => {
    expect(pluralMessage('{count} um|{count} vários', 1, 'pt-BR')).toBe('1 um')
    expect(pluralMessage('{count} um|{count} vários', 2, 'en')).toBe('2 vários')
    expect(pluralMessage('{count} igual', 5, 'en')).toBe('5 igual')
  })
})

describe('moderação', () => {
  const api = (extra: Partial<ContentAdminApi> = {}) => extra as ContentAdminApi
  const full = api({
    approvePost: async () => ({}) as never,
    rejectPost: async () => ({}) as never,
    unpublishCommunityPost: async () => ({}) as never,
  })

  it('sem approvePost a moderação está desligada', () => {
    expect(hasCommunityModeration(api())).toBe(false)
    expect(hasCommunityModeration(full)).toBe(true)
  })

  it('ações por estado (máquina de estados do desenho)', () => {
    const base = { origin: 'community' as const, pendingRevision: null }
    expect(getModerationActions({ ...base, status: 'pending_review' }, full)).toEqual({
      approve: true,
      reject: true,
      unpublish: false,
      archive: true,
    })
    expect(getModerationActions({ ...base, status: 'published' }, full)).toMatchObject({
      approve: false,
      unpublish: true,
    })
    const revision = {
      title: 't',
      excerpt: null,
      body: 'b',
      submittedAt: '2026-12-01T00:00:00.000Z',
      state: 'pending' as const,
    }
    expect(getModerationActions({ ...base, status: 'published', pendingRevision: revision }, full)).toMatchObject({
      approve: true,
      reject: true,
      unpublish: true,
    })
    expect(getModerationActions({ ...base, status: 'archived' }, full).archive).toBe(false)
    expect(getModerationActions({ ...base, status: 'pending_review', origin: 'staff' }, full)).toEqual({
      approve: false,
      reject: false,
      unpublish: false,
      archive: false,
    })
    expect(getModerationActions({ ...base, status: 'pending_review' }, api()).approve).toBe(false)
  })

  it('nota: recusar exige 1 a 500; despublicar aceita vazio', () => {
    expect(isNoteValid('', true)).toBe(false)
    expect(isNoteValid('   ', true)).toBe(false)
    expect(isNoteValid('x', true)).toBe(true)
    expect(isNoteValid('x'.repeat(500), true)).toBe(true)
    expect(isNoteValid('x'.repeat(501), false)).toBe(false)
    expect(isNoteValid('', false)).toBe(true)
  })
})

describe('origem na URL da lista', () => {
  it('ida e volta; "all" é o padrão e fica fora da URL', () => {
    expect(serializeListUrlState({ ...DEFAULT_LIST_STATE, origin: 'community' })).toBe('origin=community')
    expect(serializeListUrlState({ ...DEFAULT_LIST_STATE, origin: 'all' })).toBe('')
    expect(parseListUrlState('?origin=staff').origin).toBe('staff')
    expect(parseListUrlState('?origin=lixo').origin).toBeUndefined()
    expect(parseListUrlState('?tab=pending_review').tab).toBe('pending_review')
  })
})

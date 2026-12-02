/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Correções da revisão da comunidade (lado da tela): rascunho a partir da edição aberta, teto de fotos
 * restante, teclado do visualizador e conflito de moderação.
 */

import { describe, expect, it } from 'bun:test'
import { CONTENT_ERROR_CODES, type CommunityPost } from '@adatechnology/content-contracts'

import { getCommunityPostView } from './communityStatus'
import { resolveFocusWrap, resolveLightboxKey } from './lightboxKeyboard'
import { isPostStateChanged } from './moderation'
import { remainingPhotoRoom } from './photoRoom'
import { draftFromPost } from './storyDraft'

const published: CommunityPost = {
  id: 'p1',
  shortId: 'abc123',
  slug: 'historia',
  title: 'Título no ar',
  excerpt: null,
  body: 'Texto no ar',
  coverImageUrl: null,
  status: 'published',
  displayName: 'Maria S.',
  reviewNote: null,
  pendingRevision: null,
  publishedAt: '2026-12-01T10:00:00.000Z',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
}

describe('draftFromPost', () => {
  it('sem revisão aberta, o rascunho é o texto do post', () => {
    expect(draftFromPost(published)).toEqual({ title: 'Título no ar', displayName: 'Maria S.', body: 'Texto no ar' })
  })

  it('com revisão pendente, o editor abre com o texto da revisão, não o do ar', () => {
    const post: CommunityPost = {
      ...published,
      pendingRevision: {
        title: 'Título novo',
        excerpt: null,
        body: 'Texto novo',
        state: 'pending',
        submittedAt: '2026-12-02T10:00:00.000Z',
      },
    }
    expect(draftFromPost(post)).toEqual({ title: 'Título novo', displayName: 'Maria S.', body: 'Texto novo' })
  })

  it('com revisão recusada, abre com o texto recusado e a nota da equipe aparece', () => {
    const post: CommunityPost = {
      ...published,
      reviewNote: 'Tire a foto do documento',
      pendingRevision: {
        title: 'Título recusado',
        excerpt: null,
        body: 'Texto recusado',
        state: 'rejected',
        submittedAt: '2026-12-02T10:00:00.000Z',
      },
    }
    expect(draftFromPost(post).body).toBe('Texto recusado')
    expect(getCommunityPostView(post).revision).toEqual({ state: 'rejected', note: 'Tire a foto do documento' })
  })
})

describe('remainingPhotoRoom', () => {
  const body = '![a](https://cdn.test/a.webp)\n\n![b](https://cdn.test/b.webp)'

  it('desconta as fotos que o corpo já tem do teto configurado', () => {
    expect(remainingPhotoRoom({ maxImages: 5, body })).toBe(3)
    expect(remainingPhotoRoom({ maxImages: 5, body: 'só texto' })).toBe(5)
  })

  it('nunca fica negativo', () => {
    expect(remainingPhotoRoom({ maxImages: 1, body })).toBe(0)
  })
})

describe('teclado do visualizador de fotos', () => {
  it('Escape, setas e Tab são as teclas tratadas; o resto passa', () => {
    expect(resolveLightboxKey({ key: 'Escape' })).toBe('close')
    expect(resolveLightboxKey({ key: 'ArrowLeft' })).toBe('previous')
    expect(resolveLightboxKey({ key: 'ArrowRight' })).toBe('next')
    expect(resolveLightboxKey({ key: 'Tab' })).toBe('trap')
    expect(resolveLightboxKey({ key: 'a' })).toBeUndefined()
  })

  it('o foco dá a volta nas pontas e entra de volta quando estava fora do diálogo', () => {
    expect(resolveFocusWrap({ focusableCount: 3, activeIndex: 2, isShift: false })).toBe(0)
    expect(resolveFocusWrap({ focusableCount: 3, activeIndex: 0, isShift: true })).toBe(2)
    expect(resolveFocusWrap({ focusableCount: 3, activeIndex: 1, isShift: false })).toBeUndefined()
    expect(resolveFocusWrap({ focusableCount: 3, activeIndex: -1, isShift: false })).toBe(0)
    expect(resolveFocusWrap({ focusableCount: 3, activeIndex: -1, isShift: true })).toBe(2)
    expect(resolveFocusWrap({ focusableCount: 0, activeIndex: -1, isShift: false })).toBeUndefined()
  })
})

describe('isPostStateChanged', () => {
  it('reconhece o 409 de post mudado e nenhum outro erro', () => {
    expect(isPostStateChanged({ code: CONTENT_ERROR_CODES.POST_STATE_CHANGED, statusCode: 409 })).toBe(true)
    expect(isPostStateChanged({ code: CONTENT_ERROR_CODES.INVALID_TRANSITION })).toBe(false)
    expect(isPostStateChanged(new Error('x'))).toBe(false)
    expect(isPostStateChanged(undefined)).toBe(false)
  })
})

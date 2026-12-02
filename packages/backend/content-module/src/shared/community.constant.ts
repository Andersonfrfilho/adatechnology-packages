/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

/** Janela móvel do limite diário: sem fuso, não se burla na virada da meia-noite. */
export const COMMUNITY_WINDOW_MS = 24 * 60 * 60 * 1000

export const COMMUNITY_IMAGE_KEY_PREFIX = 'content/community'

/** Título do post anonimizado ao excluir: a linha fica só para reservar slug e contar o limite. */
export const ANONYMIZED_TITLE = '—'

/** Versão dos termos gravada no envio quando o host não configura `termsVersion`. */
export const DEFAULT_TERMS_VERSION = '2'

export const REVIEW_DECISION = {
  APPROVED: 'approved',
  REJECTED: 'rejected',
  UNPUBLISHED: 'unpublished',
  ARCHIVED: 'archived',
} as const

export const REVIEW_TARGET = { POST: 'post', REVISION: 'revision' } as const

export const COMMUNITY_ACTION = {
  SUBMIT: 'submit',
  APPROVE: 'approve',
  REJECT: 'reject',
  UNPUBLISH: 'unpublish',
} as const

/** Falha de um item do lote que não é `ContentError`: a mensagem original pode ter dado interno. */
export const BULK_UNEXPECTED_FAILURE = {
  code: 'CONTENT_UNEXPECTED',
  message: 'Não foi possível concluir esta ação.',
} as const

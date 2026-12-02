/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

/** Janela móvel do limite diário: sem fuso, não se burla na virada da meia-noite. */
export const COMMUNITY_WINDOW_MS = 24 * 60 * 60 * 1000

export const COMMUNITY_IMAGE_KEY_PREFIX = 'content/community'

/** Título do post anonimizado ao excluir: a linha fica só para reservar slug e contar o limite. */
export const ANONYMIZED_TITLE = '—'

export const COMMUNITY_ACTION = {
  SUBMIT: 'submit',
} as const

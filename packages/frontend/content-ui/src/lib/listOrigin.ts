/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PostOriginFilter } from '@adatechnology/content-contracts'

export type ListOriginParams = {
  readonly selected: PostOriginFilter | undefined
  readonly isPendingTab: boolean
  readonly hasModeration: boolean
}

export type ListOrigins = {
  /** O que o usuário escolheu (e o filtro mostra): a aba "Aguardando" não o troca. */
  readonly displayed: PostOriginFilter
  /** Origem enviada à lista: a fila de moderação só tem posts da comunidade. */
  readonly forList: PostOriginFilter | undefined
  /** Origem enviada às contagens: a mesma da lista, para "Publicados N" bater com as linhas. */
  readonly forCounts: PostOriginFilter | undefined
}

export function resolveListOrigins(params: ListOriginParams): ListOrigins {
  const displayed = params.selected ?? 'all'
  if (!params.hasModeration) return { displayed, forList: undefined, forCounts: undefined }
  return { displayed, forList: params.isPendingTab ? 'community' : displayed, forCounts: displayed }
}

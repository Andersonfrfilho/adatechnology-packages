/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Estado da lista na URL (`?q=&tab=&tags=&page=&size=&sort=&order=`): recarregar a página, voltar do
 * editor e mandar o link a um colega reabrem a lista exatamente como estava.
 */

import {
  POST_ORIGIN_FILTERS,
  POST_SORT_FIELDS,
  type PostOriginFilter,
  type PostSortField,
} from '@adatechnology/content-contracts'

import type { PostListTab } from '../hooks/usePostList'

export const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const

export type ListUrlState = {
  readonly tab?: PostListTab
  /** Só com a moderação ligada; ausente = `all`. */
  readonly origin?: PostOriginFilter
  readonly search: string
  readonly tags: readonly string[]
  readonly page: number
  readonly pageSize?: number
  readonly sort: PostSortField
  readonly order: 'asc' | 'desc'
}

export const DEFAULT_LIST_STATE: ListUrlState = {
  search: '',
  tags: [],
  page: 1,
  sort: 'updatedAt',
  order: 'desc',
}

const TABS: readonly string[] = ['pending_review', 'published', 'scheduled', 'draft', 'templates']

function positiveInteger(value: string | null): number | undefined {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

/** Lê a URL tolerando lixo: valor inválido cai no padrão, nunca quebra a tela. */
export function parseListUrlState(search: string): ListUrlState {
  const params = new URLSearchParams(search)
  const sort = params.get('sort')
  const size = positiveInteger(params.get('size'))
  const tab = params.get('tab')
  const origin = params.get('origin')
  return {
    ...DEFAULT_LIST_STATE,
    ...(tab && TABS.includes(tab) ? { tab: tab as PostListTab } : {}),
    ...(origin && (POST_ORIGIN_FILTERS as readonly string[]).includes(origin)
      ? { origin: origin as PostOriginFilter }
      : {}),
    search: params.get('q') ?? '',
    tags: (params.get('tags') ?? '').split(',').filter(Boolean),
    page: positiveInteger(params.get('page')) ?? 1,
    ...(size && (PAGE_SIZE_OPTIONS as readonly number[]).includes(size) ? { pageSize: size } : {}),
    sort: (POST_SORT_FIELDS as readonly string[]).includes(sort ?? '') ? (sort as PostSortField) : 'updatedAt',
    order: params.get('order') === 'asc' ? 'asc' : 'desc',
  }
}

/** Só grava o que difere do padrão: a URL de uma lista intocada fica limpa. */
export function serializeListUrlState(state: ListUrlState): string {
  const params = new URLSearchParams()
  if (state.tab && state.tab !== 'published') params.set('tab', state.tab)
  if (state.origin && state.origin !== 'all') params.set('origin', state.origin)
  if (state.search) params.set('q', state.search)
  if (state.tags.length > 0) params.set('tags', state.tags.join(','))
  if (state.page > 1) params.set('page', String(state.page))
  if (state.pageSize) params.set('size', String(state.pageSize))
  if (state.sort !== DEFAULT_LIST_STATE.sort) params.set('sort', state.sort)
  if (state.order !== DEFAULT_LIST_STATE.order) params.set('order', state.order)
  return params.toString()
}

export type PublicOriginTab = 'casa' | 'hospedes'

export const PUBLIC_ORIGIN_PARAM = 'origem'

export function parsePublicOriginTab(search: string): PublicOriginTab {
  return new URLSearchParams(search).get(PUBLIC_ORIGIN_PARAM) === 'hospedes' ? 'hospedes' : 'casa'
}

/** Query da lista pública: aba "casa" e página 1 ficam fora da URL. */
export function serializePublicListState(state: {
  readonly origin: PublicOriginTab
  readonly page: number
  readonly tag?: string
}): string {
  const params = new URLSearchParams()
  if (state.origin !== 'casa') params.set(PUBLIC_ORIGIN_PARAM, state.origin)
  if (state.tag) params.set('tag', state.tag)
  if (state.page > 1) params.set('page', String(state.page))
  return params.toString()
}

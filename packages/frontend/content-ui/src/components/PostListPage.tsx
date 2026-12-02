/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Página pública de lista. Página e tag vêm da URL do host (props) e saem como links, para cada
 * página da lista ser endereçável e indexável.
 */

import { formatTagLabel, type TagCount } from '@adatechnology/content-contracts'

import { useAsyncResource } from '../hooks/useAsyncResource'
import { useContentPublicApi, useContentText, useRenderLink } from '../providers/ContentProvider'
import type { PublicOriginTab } from '../lib/listUrlState'
import { Pagination } from './Pagination'
import { PostCard } from './PostCard'
import { PublicOriginTabs } from './PublicOriginTabs'

export type PostListPageProps = {
  readonly page?: number
  readonly tag?: string
  readonly pageSize?: number
  readonly getPostHref: (slug: string) => string
  /** Link de uma página/tag da lista. `tag` ausente = todas. */
  readonly getListHref: (params: {
    readonly page: number
    readonly tag?: string
    /** Só vem quando a aba "Dos hóspedes" está ativa (`casa` é o padrão e fica fora da URL). */
    readonly origin?: PublicOriginTab
  }) => string
  /** Aba ativa, lida da URL pelo host (`parsePublicOriginTab`). Só vale com `isCommunityEnabled`. */
  readonly origin?: PublicOriginTab
  /** Título visível da página. Ausente: sem `<h1>` (o host já tem o dele). */
  readonly title?: string
}

export function PostListPage({
  page = 1,
  tag,
  pageSize = 10,
  getPostHref,
  getListHref,
  title,
  origin = 'casa',
}: PostListPageProps) {
  const api = useContentPublicApi()
  const { messages } = useContentText()
  const renderLink = useRenderLink()
  const hasCommunity = api.isCommunityEnabled === true
  const activeOrigin: PublicOriginTab = hasCommunity ? origin : 'casa'
  const originParam = activeOrigin === 'hospedes' ? ({ origin: activeOrigin } as const) : {}
  const posts = useAsyncResource(
    () =>
      api.listPublishedPosts({
        page,
        pageSize,
        ...(tag ? { tag } : {}),
        ...(activeOrigin === 'hospedes' ? { origin: 'community' as const } : {}),
      }),
    JSON.stringify({ page, pageSize, tag, activeOrigin }),
  )
  const tags = useAsyncResource<readonly TagCount[]>(
    () => (api.listTags ? api.listTags() : Promise.resolve([])),
    'public-tags',
  )
  const withTag = (target: number) => getListHref({ page: target, ...(tag ? { tag } : {}), ...originParam })

  return (
    <section className="adc-root adc-public-list">
      {title && <h1 className="adc-page-title">{title}</h1>}

      {hasCommunity && (
        <PublicOriginTabs
          active={activeOrigin}
          getTabHref={(target) => getListHref({ page: 1, ...(target === 'hospedes' ? { origin: target } : {}) })}
        />
      )}

      {(tags.data?.length ?? 0) > 0 && (
        <nav className="adc-tag-filter" aria-label={messages.tagsLabel}>
          {renderLink({
            href: getListHref({ page: 1, ...originParam }),
            className: `adc-tag-chip${tag ? '' : ' adc-tag-chip--active'}`,
            ...(tag ? {} : { 'aria-current': 'page' as const }),
            children: messages.allTags,
          })}
          {tags.data?.map((entry) =>
            renderLink({
              href: getListHref({ page: 1, tag: entry.tag, ...originParam }),
              className: `adc-tag-chip${entry.tag === tag ? ' adc-tag-chip--active' : ''}`,
              ...(entry.tag === tag ? { 'aria-current': 'page' as const } : {}),
              children: `${formatTagLabel(entry.tag)} (${entry.count})`,
            }),
          )}
        </nav>
      )}

      {posts.isLoading && !posts.data ? (
        <p className="adc-state" role="status">
          {messages.loading}
        </p>
      ) : posts.error !== undefined ? (
        <div className="adc-state adc-state--error" role="alert">
          {messages.loadError}
          <button type="button" className="adc-button" onClick={posts.reload}>
            {messages.retry}
          </button>
        </div>
      ) : (posts.data?.data.length ?? 0) === 0 ? (
        <p className="adc-state">{messages.postsEmpty}</p>
      ) : (
        <div className="adc-card-grid">
          {posts.data?.data.map((post) => (
            <PostCard key={post.id} post={post} href={getPostHref(post.slug)} />
          ))}
        </div>
      )}

      {posts.data && <Pagination page={page} totalPages={posts.data.pagination.totalPages} getPageHref={withTag} />}
    </section>
  )
}

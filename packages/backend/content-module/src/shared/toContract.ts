/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  communityRevisionSchema,
  POST_ORIGIN,
  POST_STATUS,
  type CommunityPost,
  type CommunityPostStatus,
  type CommunityRevision,
  type Pagination,
  type Post,
  type PostOrigin,
  type PostReport,
  type PostReportWithPost,
  type PostStatus,
  type PostSummary,
  type PublicPost,
  type PublicPostSummary,
} from '@adatechnology/content-contracts'

import type { PostReportRow, PostRow } from '../schema/schema'
import type { PostReportListRow } from '../use-cases/contentModule.types'

/** Agendado cuja hora já passou é publicado: o painel mostra o estado que o leitor vê. */
export function effectiveStatus(row: PostRow, now: Date): PostStatus {
  if (row.status === POST_STATUS.SCHEDULED && row.publishedAt && row.publishedAt <= now) return POST_STATUS.PUBLISHED
  return row.status as PostStatus
}

// A coluna é jsonb livre: forma inválida vira ausência em vez de derrubar a listagem inteira.
export function readPendingRevision(row: PostRow): CommunityRevision | null {
  if (row.pendingRevision === null || row.pendingRevision === undefined) return null
  const parsed = communityRevisionSchema.safeParse(row.pendingRevision)
  return parsed.success ? parsed.data : null
}

export function toPostSummary(row: PostRow, now: Date, openReportCount = 0): PostSummary {
  return {
    id: row.id,
    companyId: row.companyId,
    slug: row.slug,
    shortId: row.shortId,
    title: row.title,
    excerpt: row.excerpt,
    coverImageUrl: row.coverImageUrl,
    coverImageAlt: row.coverImageAlt,
    tags: row.tags,
    tagLabels: row.tagLabels,
    status: effectiveStatus(row, now),
    isTemplate: row.isTemplate,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    authorName: row.authorName,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    canonicalUrl: row.canonicalUrl,
    readingTimeMinutes: row.readingTimeMinutes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    origin: row.origin as PostOrigin,
    authorAccountId: row.authorAccountId,
    authorDisplayName: row.authorDisplayName,
    authorReferenceMonth: row.authorReferenceMonth,
    reviewNote: row.reviewNote,
    termsAcceptedAt: row.termsAcceptedAt?.toISOString() ?? null,
    submittedAt: row.submittedAt?.toISOString() ?? null,
    pendingRevision: readPendingRevision(row),
    openReportCount,
  }
}

export function toPost(row: PostRow, now: Date, openReportCount = 0): Post {
  return { ...toPostSummary(row, now, openReportCount), body: row.body }
}

function toCommunityAuthor(row: PostRow): PublicPostSummary['communityAuthor'] {
  if (row.origin !== POST_ORIGIN.COMMUNITY) return null
  return { displayName: row.authorDisplayName ?? '', referenceMonth: row.authorReferenceMonth }
}

/** Só chamado sobre linha que passou pela condição pública — `publishedAt` existe. */
export function toPublicPostSummary(row: PostRow): PublicPostSummary {
  return {
    id: row.id,
    slug: row.slug,
    shortId: row.shortId,
    title: row.title,
    excerpt: row.excerpt,
    coverImageUrl: row.coverImageUrl,
    coverImageAlt: row.coverImageAlt,
    tags: row.tags,
    tagLabels: row.tagLabels,
    publishedAt: (row.publishedAt ?? row.createdAt).toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    authorName: row.authorName,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    canonicalUrl: row.canonicalUrl,
    readingTimeMinutes: row.readingTimeMinutes,
    origin: row.origin as PostOrigin,
    communityAuthor: toCommunityAuthor(row),
  }
}

export function toPublicPost(row: PostRow): PublicPost {
  return { ...toPublicPostSummary(row), body: row.body }
}

export function toPagination(params: { total: number; page: number; pageSize: number }): Pagination {
  return { ...params, totalPages: Math.max(1, Math.ceil(params.total / params.pageSize)) }
}

/** Visão do próprio autor: sem `archived` (nunca chega aqui) nem campos de operação. */
export function toCommunityPost(row: PostRow): CommunityPost {
  return {
    id: row.id,
    shortId: row.shortId,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    body: row.body,
    coverImageUrl: row.coverImageUrl,
    status: row.status as CommunityPostStatus,
    displayName: row.authorDisplayName ?? '',
    reviewNote: row.reviewNote,
    pendingRevision: readPendingRevision(row),
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toPostReportWithPost(row: PostReportListRow): PostReportWithPost {
  return { ...toPostReport(row), post: { id: row.postId, title: row.postTitle, slug: row.postSlug } }
}

export function toPostReport(row: PostReportRow): PostReport {
  return {
    id: row.id,
    postId: row.postId,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString() ?? null,
    resolvedBy: row.resolvedBy,
  }
}

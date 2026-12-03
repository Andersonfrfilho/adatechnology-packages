/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, ne, sql } from 'drizzle-orm'
import {
  COMMUNITY_MODERATIONS,
  DEFAULT_CONTENT_SETTINGS,
  POST_ORIGIN,
  POST_STATUS,
  type CommunityModeration,
  type ContentSettings,
} from '@adatechnology/content-contracts'

import type { ContentDatabase } from '../database.types'
import { communityImages, contentSettings, postReports, posts, type PostReportRow } from '../schema/schema'
import { COMMUNITY_WINDOW_MS } from '../shared/community.constant'
import type {
  CommunityCreateOutcome,
  CommunityImageOutcome,
  CommunityStorePort,
  PostPage,
} from '../use-cases/contentModule.types'

function toModeration(value: string): CommunityModeration {
  return (COMMUNITY_MODERATIONS as readonly string[]).includes(value)
    ? (value as CommunityModeration)
    : DEFAULT_CONTENT_SETTINGS.communityModeration
}

export class CommunityRepository implements CommunityStorePort {
  constructor(private readonly db: ContentDatabase) {}

  async createWithDailyLimit(
    params: Parameters<CommunityStorePort['createWithDailyLimit']>[0],
  ): Promise<CommunityCreateOutcome> {
    const { values, accountId, limit, now } = params
    const windowStart = new Date(now.getTime() - COMMUNITY_WINDOW_MS)
    const lockKey = `${values.companyId}:${accountId}`
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`)
      const recent = await tx
        .select({ createdAt: posts.createdAt })
        .from(posts)
        .where(
          and(
            eq(posts.companyId, values.companyId),
            eq(posts.origin, POST_ORIGIN.COMMUNITY),
            eq(posts.authorAccountId, accountId),
            gt(posts.createdAt, windowStart),
          ),
        )
        .orderBy(asc(posts.createdAt))
      // Com o limite reduzido depois, há mais posts na janela que o limite: libera quando o (n-limite+1)º sair.
      const blocking = recent[recent.length - limit]
      if (recent.length >= limit && blocking) {
        return { isLimited: true as const, freesUpAt: new Date(blocking.createdAt.getTime() + COMMUNITY_WINDOW_MS) }
      }
      const [row] = await tx.insert(posts).values(values).returning()
      if (!row) throw new Error('content-module: insert em posts não retornou linha')
      return { isLimited: false as const, row }
    })
  }

  async listByAuthor(params: Parameters<CommunityStorePort['listByAuthor']>[0]): Promise<PostPage> {
    const where = and(
      eq(posts.companyId, params.companyId),
      eq(posts.origin, POST_ORIGIN.COMMUNITY),
      eq(posts.authorAccountId, params.accountId),
      ne(posts.status, POST_STATUS.ARCHIVED),
    )
    const [rows, [counted]] = await Promise.all([
      this.db
        .select()
        .from(posts)
        .where(where)
        .orderBy(desc(posts.updatedAt), asc(posts.id))
        .limit(params.pageSize)
        .offset((params.page - 1) * params.pageSize),
      this.db
        .select({ value: sql<number>`count(*)::int` })
        .from(posts)
        .where(where),
    ])
    return { rows, total: counted?.value ?? 0 }
  }

  async getSettings(params: { companyId: string }): Promise<ContentSettings> {
    const [row] = await this.db
      .select()
      .from(contentSettings)
      .where(eq(contentSettings.companyId, params.companyId))
      .limit(1)
    if (!row) return DEFAULT_CONTENT_SETTINGS
    return {
      communityModeration: toModeration(row.communityModeration),
      communityDailyLimit: row.communityDailyLimit,
      maxImagesPerPost: row.maxImagesPerPost,
    }
  }

  async findOwnedImageUrls(
    params: Parameters<CommunityStorePort['findOwnedImageUrls']>[0],
  ): Promise<readonly string[]> {
    if (params.urls.length === 0) return []
    const rows = await this.db
      .select({ url: communityImages.url })
      .from(communityImages)
      .where(
        and(
          eq(communityImages.companyId, params.companyId),
          eq(communityImages.accountId, params.accountId),
          inArray(communityImages.url, [...params.urls]),
        ),
      )
    return rows.map((row) => row.url)
  }

  async recordImageWithDailyCap(
    params: Parameters<CommunityStorePort['recordImageWithDailyCap']>[0],
  ): Promise<CommunityImageOutcome> {
    const { cap, ...values } = params
    const windowStart = new Date(values.createdAt.getTime() - COMMUNITY_WINDOW_MS)
    // Chave própria (sufixo `:images`): não serializa o envio de foto com a criação de post da mesma conta.
    const lockKey = `${values.companyId}:${values.accountId}:images`
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${lockKey}))`)
      const recent = await tx
        .select({ createdAt: communityImages.createdAt })
        .from(communityImages)
        .where(
          and(
            eq(communityImages.companyId, values.companyId),
            eq(communityImages.accountId, values.accountId),
            gt(communityImages.createdAt, windowStart),
          ),
        )
        .orderBy(asc(communityImages.createdAt))
      const blocking = recent[recent.length - cap]
      if (recent.length >= cap && blocking) {
        return { isLimited: true as const, freesUpAt: new Date(blocking.createdAt.getTime() + COMMUNITY_WINDOW_MS) }
      }
      await tx.insert(communityImages).values(values)
      return { isLimited: false as const }
    })
  }

  async listRecentImageDates(
    params: Parameters<CommunityStorePort['listRecentImageDates']>[0],
  ): Promise<readonly Date[]> {
    const rows = await this.db
      .select({ createdAt: communityImages.createdAt })
      .from(communityImages)
      .where(
        and(
          eq(communityImages.companyId, params.companyId),
          eq(communityImages.accountId, params.accountId),
          gt(communityImages.createdAt, params.since),
        ),
      )
      .orderBy(asc(communityImages.createdAt))
    return rows.map((row) => row.createdAt)
  }

  async upsertSettings(params: Parameters<CommunityStorePort['upsertSettings']>[0]): Promise<ContentSettings> {
    const { companyId, settings, now } = params
    const values = { ...settings, updatedAt: now }
    await this.db
      .insert(contentSettings)
      .values({ companyId, ...values })
      .onConflictDoUpdate({ target: contentSettings.companyId, set: values })
    return settings
  }

  async createReport(params: Parameters<CommunityStorePort['createReport']>[0]): Promise<PostReportRow> {
    const { now, ...values } = params
    const [row] = await this.db
      .insert(postReports)
      .values({ ...values, createdAt: now })
      .returning()
    if (!row) throw new Error('content-module: insert em post_reports não retornou linha')
    return row
  }

  async listReports(
    params: Parameters<CommunityStorePort['listReports']>[0],
  ): ReturnType<CommunityStorePort['listReports']> {
    const where = and(
      eq(postReports.companyId, params.companyId),
      params.status === 'open' ? isNull(postReports.resolvedAt) : isNotNull(postReports.resolvedAt),
    )
    // Join na mesma consulta (sem N+1), preso à empresa dos dois lados.
    const [rows, [counted]] = await Promise.all([
      this.db
        .select({ report: postReports, postTitle: posts.title, postSlug: posts.slug })
        .from(postReports)
        .innerJoin(posts, and(eq(posts.id, postReports.postId), eq(posts.companyId, postReports.companyId)))
        .where(where)
        .orderBy(desc(postReports.createdAt), asc(postReports.id))
        .limit(params.pageSize)
        .offset((params.page - 1) * params.pageSize)
        .then((joined) => joined.map(({ report, postTitle, postSlug }) => ({ ...report, postTitle, postSlug }))),
      this.db
        .select({ value: sql<number>`count(*)::int` })
        .from(postReports)
        .where(where),
    ])
    return { rows, total: counted?.value ?? 0 }
  }

  async resolveReport(params: Parameters<CommunityStorePort['resolveReport']>[0]): Promise<PostReportRow | undefined> {
    const [row] = await this.db
      .update(postReports)
      .set({
        resolvedAt: sql`coalesce(${postReports.resolvedAt}, ${params.now.toISOString()}::timestamptz)`,
        resolvedBy: sql`coalesce(${postReports.resolvedBy}, ${params.actorUserId})`,
      })
      .where(and(eq(postReports.companyId, params.companyId), eq(postReports.id, params.id)))
      .returning()
    return row
  }

  async countOpenReports(
    params: Parameters<CommunityStorePort['countOpenReports']>[0],
  ): Promise<ReadonlyMap<string, number>> {
    if (params.postIds.length === 0) return new Map()
    const rows = await this.db
      .select({ postId: postReports.postId, value: sql<number>`count(*)::int` })
      .from(postReports)
      .where(
        and(
          eq(postReports.companyId, params.companyId),
          isNull(postReports.resolvedAt),
          inArray(postReports.postId, [...params.postIds]),
        ),
      )
      .groupBy(postReports.postId)
    return new Map(rows.map((row) => [row.postId, row.value]))
  }
}

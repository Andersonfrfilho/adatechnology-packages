/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { and, asc, desc, eq, gt, inArray, ne, sql } from 'drizzle-orm'
import {
  COMMUNITY_MODERATIONS,
  DEFAULT_CONTENT_SETTINGS,
  POST_ORIGIN,
  POST_STATUS,
  type CommunityModeration,
  type ContentSettings,
} from '@adatechnology/content-contracts'

import type { ContentDatabase } from '../database.types'
import { communityImages, contentSettings, posts } from '../schema/schema'
import { COMMUNITY_WINDOW_MS } from '../shared/community.constant'
import type { CommunityCreateOutcome, CommunityStorePort, PostPage } from '../use-cases/contentModule.types'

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

  async recordImage(params: Parameters<CommunityStorePort['recordImage']>[0]): Promise<void> {
    await this.db.insert(communityImages).values(params)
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
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Dublê em memória do `CommunityStorePort`. A atomicidade do limite diário (trava na transação) só se
 * prova no Postgres real — ver `repositories/community.sql.test.ts`; aqui vale a regra de contagem.
 */

import { randomUUID } from 'node:crypto'
import {
  DEFAULT_CONTENT_SETTINGS,
  POST_ORIGIN,
  POST_STATUS,
  type ContentSettings,
} from '@adatechnology/content-contracts'

import type { PostReportRow, PostRow } from '../schema/schema'
import { COMMUNITY_WINDOW_MS } from '../shared/community.constant'
import type { CommunityStorePort, PostStorePort } from '../use-cases/contentModule.types'

type StoredImage = { companyId: string; accountId: string; storageKey: string; url: string; createdAt: Date }

export type InMemoryCommunityStore = CommunityStorePort & {
  readonly images: StoredImage[]
  readonly reports: PostReportRow[]
  setSettings(companyId: string, settings: Partial<ContentSettings>): void
}

export function createInMemoryCommunityStore(
  postStore: PostStorePort & { readonly rows: PostRow[] },
): InMemoryCommunityStore {
  const images: StoredImage[] = []
  const reports: PostReportRow[] = []
  const settingsByCompany = new Map<string, ContentSettings>()

  return {
    images,
    reports,

    setSettings(companyId, settings) {
      settingsByCompany.set(companyId, {
        ...DEFAULT_CONTENT_SETTINGS,
        ...settingsByCompany.get(companyId),
        ...settings,
      })
    },

    async createWithDailyLimit({ values, accountId, limit, now }) {
      const windowStart = now.getTime() - COMMUNITY_WINDOW_MS
      const recent = postStore.rows
        .filter(
          (row) =>
            row.companyId === values.companyId &&
            row.origin === POST_ORIGIN.COMMUNITY &&
            row.authorAccountId === accountId &&
            row.createdAt.getTime() > windowStart,
        )
        .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())
      const blocking = recent[recent.length - limit]
      if (recent.length >= limit && blocking) {
        return { isLimited: true, freesUpAt: new Date(blocking.createdAt.getTime() + COMMUNITY_WINDOW_MS) }
      }
      return { isLimited: false, row: await postStore.create(values) }
    },

    async listByAuthor({ companyId, accountId, page, pageSize }) {
      const rows = postStore.rows
        .filter(
          (row) =>
            row.companyId === companyId &&
            row.origin === POST_ORIGIN.COMMUNITY &&
            row.authorAccountId === accountId &&
            row.status !== POST_STATUS.ARCHIVED,
        )
        .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime() || left.id.localeCompare(right.id))
      return { rows: rows.slice((page - 1) * pageSize, page * pageSize).map((row) => ({ ...row })), total: rows.length }
    },

    async getSettings({ companyId }) {
      return settingsByCompany.get(companyId) ?? DEFAULT_CONTENT_SETTINGS
    },

    async findOwnedImageUrls({ companyId, accountId, urls }) {
      return images
        .filter((image) => image.companyId === companyId && image.accountId === accountId && urls.includes(image.url))
        .map((image) => image.url)
    },

    async recordImageWithDailyCap({ cap, ...params }) {
      const since = new Date(params.createdAt.getTime() - COMMUNITY_WINDOW_MS)
      const recent = images
        .filter(
          (image) =>
            image.companyId === params.companyId && image.accountId === params.accountId && image.createdAt > since,
        )
        .map((image) => image.createdAt)
        .sort((left, right) => left.getTime() - right.getTime())
      const blocking = recent[recent.length - cap]
      if (recent.length >= cap && blocking) {
        return { isLimited: true, freesUpAt: new Date(blocking.getTime() + COMMUNITY_WINDOW_MS) }
      }
      images.push({ ...params })
      return { isLimited: false }
    },

    async listRecentImageDates({ companyId, accountId, since }) {
      return images
        .filter((image) => image.companyId === companyId && image.accountId === accountId && image.createdAt > since)
        .map((image) => image.createdAt)
        .sort((left, right) => left.getTime() - right.getTime())
    },

    async upsertSettings({ companyId, settings }) {
      settingsByCompany.set(companyId, { ...settings })
      return settings
    },

    async createReport({ companyId, postId, reason, now }) {
      const row: PostReportRow = {
        id: randomUUID(),
        companyId,
        postId,
        reason,
        createdAt: now,
        resolvedAt: null,
        resolvedBy: null,
      }
      reports.push(row)
      return { ...row }
    },

    async listReports({ companyId, status, page, pageSize }) {
      const matched = reports
        .filter((row) => row.companyId === companyId && (status === 'open') === (row.resolvedAt === null))
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime() || left.id.localeCompare(right.id))
      const titleOf = (postId: string) => postStore.rows.find((post) => post.id === postId)
      return {
        rows: matched.slice((page - 1) * pageSize, page * pageSize).map((row) => ({
          ...row,
          postTitle: titleOf(row.postId)?.title ?? '',
          postSlug: titleOf(row.postId)?.slug ?? '',
        })),
        total: matched.length,
      }
    },

    async resolveReport({ companyId, id, actorUserId, now }) {
      const row = reports.find((candidate) => candidate.companyId === companyId && candidate.id === id)
      if (!row) return undefined
      row.resolvedAt ??= now
      row.resolvedBy ??= actorUserId
      return { ...row }
    },

    async countOpenReports({ companyId, postIds }) {
      const counts = new Map<string, number>()
      for (const row of reports) {
        if (row.companyId !== companyId || row.resolvedAt !== null || !postIds.includes(row.postId)) continue
        counts.set(row.postId, (counts.get(row.postId) ?? 0) + 1)
      }
      return counts
    },
  }
}

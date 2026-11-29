/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { and, asc, eq, gte, inArray, sql } from 'drizzle-orm'

import type { CreateLinkData, LinkIcon, UpdateLinkData } from '@adatechnology/link-hub-contracts'

import type { LinkHubDatabase } from '../database.types'
import { linkClickDays, links, type LinkRow } from '../schema/schema'
import type { CompanyReference, LinkReference, LinkStorePort, StoredLink } from '../use-cases/linkHub.types'

function toStoredLink(row: LinkRow): StoredLink {
  return {
    id: row.id,
    title: row.title,
    ...(row.subtitle ? { subtitle: row.subtitle } : {}),
    url: row.url,
    icon: row.icon as LinkIcon,
    isEnabled: row.isEnabled,
    isHighlighted: row.isHighlighted,
    sortOrder: row.sortOrder,
    translations: row.translations,
    clickCount: row.clickCount,
    ...(row.lastClickedAt ? { lastClickedAt: row.lastClickedAt.toISOString() } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function toUpdateValues(data: UpdateLinkData): Partial<typeof links.$inferInsert> {
  const values: Partial<typeof links.$inferInsert> = {}
  if (data.title !== undefined) values.title = data.title
  if (data.subtitle !== undefined) values.subtitle = data.subtitle === '' ? null : data.subtitle
  if (data.url !== undefined) values.url = data.url
  if (data.icon !== undefined) values.icon = data.icon
  if (data.isEnabled !== undefined) values.isEnabled = data.isEnabled
  if (data.isHighlighted !== undefined) values.isHighlighted = data.isHighlighted
  if (data.translations !== undefined) values.translations = data.translations
  return values
}

export class LinkRepository implements LinkStorePort {
  constructor(private readonly db: LinkHubDatabase) {}

  async list(params: CompanyReference): Promise<StoredLink[]> {
    const rows = await this.db
      .select()
      .from(links)
      .where(eq(links.companyId, params.companyId))
      .orderBy(asc(links.sortOrder), asc(links.createdAt))
    return rows.map(toStoredLink)
  }

  async count(params: CompanyReference): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(links)
      .where(eq(links.companyId, params.companyId))
    return row?.total ?? 0
  }

  async create(
    params: CompanyReference & { readonly data: CreateLinkData; readonly sortOrder: number },
  ): Promise<StoredLink> {
    const { data } = params
    const [row] = await this.db
      .insert(links)
      .values({
        companyId: params.companyId,
        title: data.title,
        subtitle: data.subtitle ? data.subtitle : null,
        url: data.url,
        icon: data.icon,
        isEnabled: data.isEnabled,
        isHighlighted: data.isHighlighted,
        translations: data.translations,
        sortOrder: params.sortOrder,
      })
      .returning()
    if (!row) throw new Error('Insert returned no row.')
    return toStoredLink(row)
  }

  async update(
    params: LinkReference & { readonly data: UpdateLinkData; readonly now: Date },
  ): Promise<StoredLink | undefined> {
    const [row] = await this.db
      .update(links)
      .set({ ...toUpdateValues(params.data), updatedAt: params.now })
      .where(and(eq(links.id, params.id), eq(links.companyId, params.companyId)))
      .returning()
    return row ? toStoredLink(row) : undefined
  }

  async remove(params: LinkReference): Promise<boolean> {
    const rows = await this.db
      .delete(links)
      .where(and(eq(links.id, params.id), eq(links.companyId, params.companyId)))
      .returning({ id: links.id })
    return rows.length > 0
  }

  async reorder(params: CompanyReference & { readonly ids: readonly string[] }): Promise<void> {
    if (params.ids.length === 0) return
    await this.db.transaction(async (transaction) => {
      await Promise.all(
        params.ids.map((id, index) =>
          transaction
            .update(links)
            .set({ sortOrder: index })
            .where(and(eq(links.id, id), eq(links.companyId, params.companyId))),
        ),
      )
    })
  }

  async recordClick(params: LinkReference & { readonly now: Date; readonly day: string }): Promise<boolean> {
    return this.db.transaction(async (transaction) => {
      const counted = await transaction
        .update(links)
        .set({ clickCount: sql`${links.clickCount} + 1`, lastClickedAt: params.now })
        .where(and(eq(links.id, params.id), eq(links.companyId, params.companyId), eq(links.isEnabled, true)))
        .returning({ id: links.id })
      if (counted.length === 0) return false
      await transaction
        .insert(linkClickDays)
        .values({ linkId: params.id, day: params.day, clicks: 1 })
        .onConflictDoUpdate({
          target: [linkClickDays.linkId, linkClickDays.day],
          set: { clicks: sql`${linkClickDays.clicks} + 1` },
        })
      return true
    })
  }

  async countClicksSince(
    params: CompanyReference & { readonly sinceDay: string },
  ): Promise<ReadonlyMap<string, number>> {
    const companyLinks = this.db.select({ id: links.id }).from(links).where(eq(links.companyId, params.companyId))
    const rows = await this.db
      .select({ linkId: linkClickDays.linkId, total: sql<number>`sum(${linkClickDays.clicks})::int` })
      .from(linkClickDays)
      .where(and(inArray(linkClickDays.linkId, companyLinks), gte(linkClickDays.day, params.sinceDay)))
      .groupBy(linkClickDays.linkId)
    return new Map(rows.map((row) => [row.linkId, row.total]))
  }
}

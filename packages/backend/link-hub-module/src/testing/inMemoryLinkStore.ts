/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { randomUUID } from 'node:crypto'

import type { CreateLinkData, UpdateLinkData } from '@adatechnology/link-hub-contracts'

import type { CompanyReference, LinkReference, LinkStorePort, StoredLink } from '../use-cases/linkHub.types'

type Entry = StoredLink & { readonly companyId: string }

/** Test double with the same rules as the Drizzle repository (ownership, enabled-only clicks). */
export function createInMemoryLinkStore(): LinkStorePort {
  const entries = new Map<string, Entry>()
  const days = new Map<string, number>()

  function owned(params: LinkReference): Entry | undefined {
    const entry = entries.get(params.id)
    return entry?.companyId === params.companyId ? entry : undefined
  }

  function strip(entry: Entry): StoredLink {
    return Object.fromEntries(Object.entries(entry).filter(([key]) => key !== 'companyId')) as StoredLink
  }

  function ofCompany(params: CompanyReference): Entry[] {
    return [...entries.values()]
      .filter((entry) => entry.companyId === params.companyId)
      .sort((left, right) => left.sortOrder - right.sortOrder || left.createdAt.localeCompare(right.createdAt))
  }

  return {
    async list(params) {
      return ofCompany(params).map(strip)
    },
    async count(params) {
      return ofCompany(params).length
    },
    async create(params: CompanyReference & { readonly data: CreateLinkData; readonly sortOrder: number }) {
      const now = new Date().toISOString()
      const { subtitle, ...data } = params.data
      const entry: Entry = {
        ...data,
        ...(subtitle ? { subtitle } : {}),
        id: randomUUID(),
        companyId: params.companyId,
        sortOrder: params.sortOrder,
        clickCount: 0,
        createdAt: now,
        updatedAt: now,
      }
      entries.set(entry.id, entry)
      return strip(entry)
    },
    async update(params: LinkReference & { readonly data: UpdateLinkData; readonly now: Date }) {
      const entry = owned(params)
      if (!entry) return undefined
      const { subtitle, ...data } = params.data
      const { subtitle: currentSubtitle, ...current } = entry
      const nextSubtitle = subtitle === undefined ? currentSubtitle : subtitle
      const next: Entry = {
        ...current,
        ...data,
        ...(nextSubtitle ? { subtitle: nextSubtitle } : {}),
        updatedAt: params.now.toISOString(),
      }
      entries.set(next.id, next)
      return strip(next)
    },
    async remove(params) {
      if (!owned(params)) return false
      entries.delete(params.id)
      return true
    },
    async reorder(params) {
      params.ids.forEach((id, index) => {
        const entry = owned({ companyId: params.companyId, id })
        if (entry) entries.set(id, { ...entry, sortOrder: index })
      })
    },
    async recordClick(params) {
      const entry = owned(params)
      if (!entry?.isEnabled) return false
      entries.set(entry.id, { ...entry, clickCount: entry.clickCount + 1, lastClickedAt: params.now.toISOString() })
      const key = `${entry.id}|${params.day}`
      days.set(key, (days.get(key) ?? 0) + 1)
      return true
    },
    async countClicksSince(params) {
      const ids = new Set(ofCompany(params).map((entry) => entry.id))
      const totals = new Map<string, number>()
      for (const [key, clicks] of days) {
        const [linkId = '', day = ''] = key.split('|')
        if (ids.has(linkId) && day >= params.sinceDay) totals.set(linkId, (totals.get(linkId) ?? 0) + clicks)
      }
      return totals
    },
  }
}

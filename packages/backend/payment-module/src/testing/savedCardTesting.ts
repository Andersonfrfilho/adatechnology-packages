/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Banco de cartões salvos em memória, com as mesmas regras do `DrizzleSavedCardStore`.
 */

import { randomUUID } from 'node:crypto'

import type { NewSavedCard, OwnerScope, StoredSavedCard } from '../savedCards/savedCard.types'
import type { SavedCardStore } from '../savedCards/SavedCardStore'

type Mutable<T> = { -readonly [K in keyof T]: T[K] }

export function createInMemorySavedCardStore(): SavedCardStore & { readonly cards: StoredSavedCard[] } {
  const cards: Mutable<StoredSavedCard>[] = []
  const owns = (card: StoredSavedCard, scope: OwnerScope) =>
    card.tenantKey === scope.tenantKey && card.ownerRef === scope.ownerRef
  const active = (scope: OwnerScope & { id: string }) =>
    cards.find((card) => owns(card, scope) && card.id === scope.id && card.removedAt === null)

  return {
    cards,
    async listActive(scope) {
      return cards
        .filter((card) => owns(card, scope) && card.removedAt === null)
        .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.createdAt.getTime() - a.createdAt.getTime())
        .map((card) => ({ ...card }))
    },
    async findActive(scope) {
      const card = active(scope)
      return card ? { ...card } : null
    },
    async insert(card: NewSavedCard, at) {
      const row: Mutable<StoredSavedCard> = {
        ...card,
        id: randomUUID(),
        isDefault: false,
        lastUsedAt: null,
        removedAt: null,
        createdAt: at,
        updatedAt: at,
      }
      cards.push(row)
      return { ...row }
    },
    async replaceToken(scope, token, at) {
      const card = active(scope)
      if (!card) return null
      Object.assign(card, token, { updatedAt: at })
      return { ...card }
    },
    async setDefault(scope, at) {
      const card = active(scope)
      if (!card) return null
      for (const other of cards) if (owns(other, scope) && other.isDefault) other.isDefault = false
      card.isDefault = true
      card.updatedAt = at
      return { ...card }
    },
    async remove(scope, at) {
      const card = active(scope)
      if (!card) return false
      Object.assign(card, { token: null, isDefault: false, removedAt: at, updatedAt: at })
      return true
    },
    async markUsed(scope, at) {
      const card = active(scope)
      if (card) Object.assign(card, { lastUsedAt: at, updatedAt: at })
    },
  }
}

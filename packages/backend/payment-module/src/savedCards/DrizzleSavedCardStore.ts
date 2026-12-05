/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { and, desc, eq, isNull } from 'drizzle-orm'

import type { CardBrand } from '@adatechnology/payment-contracts'

import type { PaymentDatabase } from '../database.types'
import { savedCards } from '../schema/schema'
import type { SavedCardRow } from '../schema/schema'
import type { NewSavedCard, OwnerScope, StoredSavedCard } from './savedCard.types'
import type { SavedCardStore } from './SavedCardStore'

function toStored(row: SavedCardRow): StoredSavedCard {
  return { ...row, brand: row.brand as CardBrand }
}

function ownerOf(scope: OwnerScope) {
  return and(eq(savedCards.tenantKey, scope.tenantKey), eq(savedCards.ownerRef, scope.ownerRef))
}

function activeCard(scope: OwnerScope & { readonly id: string }) {
  return and(ownerOf(scope), eq(savedCards.id, scope.id), isNull(savedCards.removedAt))
}

export class DrizzleSavedCardStore implements SavedCardStore {
  constructor(private readonly db: PaymentDatabase) {}

  async listActive(scope: OwnerScope): Promise<StoredSavedCard[]> {
    const rows = await this.db
      .select()
      .from(savedCards)
      .where(and(ownerOf(scope), isNull(savedCards.removedAt)))
      .orderBy(desc(savedCards.isDefault), desc(savedCards.createdAt))
    return rows.map(toStored)
  }

  async findActive(scope: OwnerScope & { readonly id: string }): Promise<StoredSavedCard | null> {
    const [row] = await this.db.select().from(savedCards).where(activeCard(scope)).limit(1)
    return row ? toStored(row) : null
  }

  async insert(card: NewSavedCard, at: Date): Promise<StoredSavedCard> {
    const [row] = await this.db
      .insert(savedCards)
      .values({ ...card, createdAt: at, updatedAt: at })
      .returning()
    if (!row) throw new Error('saved card insert returned no row')
    return toStored(row)
  }

  async replaceToken(
    scope: OwnerScope & { readonly id: string },
    token: { readonly token: string; readonly tokenHash: string; readonly providerCustomerId: string | null },
    at: Date,
  ): Promise<StoredSavedCard | null> {
    const [row] = await this.db
      .update(savedCards)
      .set({ ...token, updatedAt: at })
      .where(activeCard(scope))
      .returning()
    return row ? toStored(row) : null
  }

  async setDefault(scope: OwnerScope & { readonly id: string }, at: Date): Promise<StoredSavedCard | null> {
    return this.db.transaction(async (tx) => {
      const [target] = await tx.select({ id: savedCards.id }).from(savedCards).where(activeCard(scope)).for('update')
      if (!target) return null
      await tx
        .update(savedCards)
        .set({ isDefault: false, updatedAt: at })
        .where(and(ownerOf(scope), eq(savedCards.isDefault, true)))
      const [row] = await tx
        .update(savedCards)
        .set({ isDefault: true, updatedAt: at })
        .where(activeCard(scope))
        .returning()
      return row ? toStored(row) : null
    })
  }

  async remove(scope: OwnerScope & { readonly id: string }, at: Date): Promise<boolean> {
    const rows = await this.db
      .update(savedCards)
      .set({ token: null, isDefault: false, removedAt: at, updatedAt: at })
      .where(activeCard(scope))
      .returning({ id: savedCards.id })
    return rows.length > 0
  }

  async markUsed(scope: OwnerScope & { readonly id: string }, at: Date): Promise<void> {
    await this.db.update(savedCards).set({ lastUsedAt: at, updatedAt: at }).where(activeCard(scope))
  }
}

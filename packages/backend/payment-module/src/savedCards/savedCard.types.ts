/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CardBrand } from '@adatechnology/payment-contracts'

/** Linha guardada. `token` é o que está no banco (selado, se o host passou `tokenCipher`). */
export type StoredSavedCard = {
  readonly id: string
  readonly tenantKey: string
  readonly ownerRef: string
  readonly provider: string
  readonly token: string | null
  readonly tokenHash: string
  readonly providerCustomerId: string | null
  readonly brand: CardBrand
  readonly last4: string
  readonly expiryMonth: number
  readonly expiryYear: number
  readonly isDefault: boolean
  readonly lastUsedAt: Date | null
  readonly removedAt: Date | null
  readonly createdAt: Date
  readonly updatedAt: Date
}

export type NewSavedCard = Omit<
  StoredSavedCard,
  'id' | 'isDefault' | 'lastUsedAt' | 'removedAt' | 'createdAt' | 'updatedAt'
>

/** O que vai para a tela: nunca o token. */
export type SavedCardView = {
  readonly id: string
  readonly provider: string
  readonly brand: CardBrand
  readonly last4: string
  readonly expiryMonth: number
  readonly expiryYear: number
  readonly isDefault: boolean
  readonly isExpired: boolean
  readonly lastUsedAt: Date | null
  readonly createdAt: Date
}

/**
 * Selo do token, do host (ex.: `secret-envelope` com AAD por empresa). Sem ele o token vai em claro:
 * só cobra pela conta de quem o emitiu, mas selar é o recomendado.
 */
export type SavedCardTokenCipher = {
  seal(plain: string, context: { readonly tenantKey: string; readonly ownerRef: string }): Promise<string> | string
  open(sealed: string, context: { readonly tenantKey: string; readonly ownerRef: string }): Promise<string> | string
}

export type OwnerScope = { readonly tenantKey: string; readonly ownerRef: string }

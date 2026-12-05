/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Banco dos cartões salvos, como porta. `DrizzleSavedCardStore` e `createInMemorySavedCardStore`
 * (em `./testing`). Toda leitura e escrita é escopada por empresa + pessoa: id de cartão de outra
 * pessoa se comporta como inexistente.
 */

import type { NewSavedCard, OwnerScope, StoredSavedCard } from './savedCard.types'

export interface SavedCardStore {
  /** Cartões ainda salvos (não removidos) da pessoa. */
  listActive(scope: OwnerScope): Promise<StoredSavedCard[]>
  findActive(scope: OwnerScope & { readonly id: string }): Promise<StoredSavedCard | null>
  insert(card: NewSavedCard, at: Date): Promise<StoredSavedCard>
  /** Troca o token de um cartão já salvo (o provedor tokenizou de novo o mesmo cartão). */
  replaceToken(
    scope: OwnerScope & { readonly id: string },
    token: { readonly token: string; readonly tokenHash: string; readonly providerCustomerId: string | null },
    at: Date,
  ): Promise<StoredSavedCard | null>
  /** Deixa só este como padrão da pessoa, numa transação. */
  setDefault(scope: OwnerScope & { readonly id: string }, at: Date): Promise<StoredSavedCard | null>
  /** Apaga o token e marca removido. Devolve falso se já não existia. */
  remove(scope: OwnerScope & { readonly id: string }, at: Date): Promise<boolean>
  markUsed(scope: OwnerScope & { readonly id: string }, at: Date): Promise<void>
}

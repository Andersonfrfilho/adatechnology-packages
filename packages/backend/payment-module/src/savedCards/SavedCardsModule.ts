/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cartões salvos de quem compra: guardar depois de uma compra, listar com o padrão primeiro, trocar
 * o padrão, remover e transformar um cartão salvo em `CardSource` para `chargeCard` do provedor.
 *
 * O módulo não fala com provedor nenhum: o host cobra pelo `CardPaymentPort` (Asaas, Stripe...) e só
 * guarda aqui o `CardToken` que voltou. Trocar de provedor não muda esta camada; cartão de um
 * provedor só é oferecido quando o host pede os cartões daquele provedor (`listCards({ provider })`).
 *
 * Quem é a pessoa (`ownerRef`) o host decide, e deve ser alguém autenticado: oferecer cartão salvo a
 * um contato só reconhecido por telefone digitado deixaria qualquer um cobrar o cartão dos outros.
 */

import { createHash } from 'node:crypto'

import { PaymentConfigInvalidError, SavedCardNotFoundError } from '@adatechnology/payment-contracts'
import type { CardSource, CardToken } from '@adatechnology/payment-contracts'

import type { OwnerScope, SavedCardTokenCipher, SavedCardView, StoredSavedCard } from './savedCard.types'
import type { SavedCardStore } from './SavedCardStore'

const DEFAULT_MAX_CARDS_PER_OWNER = 5
const OWNER_REF_MAX_LENGTH = 200

export type CreateSavedCardsModuleParams = {
  readonly store: SavedCardStore
  readonly tokenCipher?: SavedCardTokenCipher | undefined
  /** Cartões ativos por pessoa; o mais antigo sem uso sai quando passa (padrão 5). */
  readonly maxCardsPerOwner?: number | undefined
  readonly clock?: { now(): Date } | undefined
}

export type SaveCardInput = OwnerScope & {
  readonly card: CardToken
  /** Torna este o cartão padrão (o primeiro cartão da pessoa sempre vira padrão). */
  readonly makeDefault?: boolean | undefined
}

export type SavedCardSource = {
  readonly provider: string
  readonly source: Extract<CardSource, { kind: 'token' }>
  readonly card: SavedCardView
}

export type SavedCardsModule = {
  saveCard(input: SaveCardInput): Promise<SavedCardView>
  listCards(input: OwnerScope & { readonly provider?: string | undefined }): Promise<SavedCardView[]>
  setDefaultCard(input: OwnerScope & { readonly cardId: string }): Promise<SavedCardView>
  removeCard(input: OwnerScope & { readonly cardId: string }): Promise<void>
  /** O token aberto, pronto para `chargeCard`. Cartão vencido ou de outra pessoa = `SavedCardNotFoundError`. */
  resolveCardSource(input: OwnerScope & { readonly cardId: string }): Promise<SavedCardSource>
  /** Depois de cobrar com o cartão salvo: guarda quando foi usado. */
  markCardUsed(input: OwnerScope & { readonly cardId: string }): Promise<void>
}

export function hashCardToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function isCardExpired(card: { expiryMonth: number; expiryYear: number }, now: Date): boolean {
  // Validade "07/2030" vale até o fim de julho de 2030. Mês 0 = o provedor não informou.
  if (card.expiryMonth < 1 || card.expiryYear < 1) return false
  const year = now.getUTCFullYear()
  const month = now.getUTCMonth() + 1
  return card.expiryYear < year || (card.expiryYear === year && card.expiryMonth < month)
}

function assertScope(scope: OwnerScope): void {
  if (!scope.tenantKey || !scope.ownerRef || scope.ownerRef.length > OWNER_REF_MAX_LENGTH) {
    throw new PaymentConfigInvalidError('cartão salvo precisa de tenantKey e ownerRef (até 200 caracteres)')
  }
}

function assertCardToken(card: CardToken): void {
  if (!card.token) throw new PaymentConfigInvalidError('token do cartão vazio')
  if (!/^\d{0,4}$/.test(card.last4)) throw new PaymentConfigInvalidError('last4 deve ter até 4 dígitos')
}

export function createSavedCardsModule(params: CreateSavedCardsModuleParams): SavedCardsModule {
  const { store, tokenCipher } = params
  const maxCards = params.maxCardsPerOwner ?? DEFAULT_MAX_CARDS_PER_OWNER
  const now = () => params.clock?.now() ?? new Date()

  function toView(card: StoredSavedCard, at: Date): SavedCardView {
    return {
      id: card.id,
      provider: card.provider,
      brand: card.brand,
      last4: card.last4,
      expiryMonth: card.expiryMonth,
      expiryYear: card.expiryYear,
      isDefault: card.isDefault,
      isExpired: isCardExpired(card, at),
      lastUsedAt: card.lastUsedAt,
      createdAt: card.createdAt,
    }
  }

  async function seal(token: string, scope: OwnerScope): Promise<string> {
    return tokenCipher ? tokenCipher.seal(token, scope) : token
  }

  async function findOrThrow(scope: OwnerScope & { readonly id: string }): Promise<StoredSavedCard> {
    assertScope(scope)
    const card = await store.findActive(scope)
    if (!card) throw new SavedCardNotFoundError()
    return card
  }

  /** Sobrou cartão demais? Tira os mais antigos que não são o padrão. */
  async function trim(scope: OwnerScope, at: Date): Promise<void> {
    const cards = await store.listActive(scope)
    const extra = cards.length - maxCards
    if (extra <= 0) return
    const removable = cards
      .filter((card) => !card.isDefault)
      .sort((a, b) => (a.lastUsedAt ?? a.createdAt).getTime() - (b.lastUsedAt ?? b.createdAt).getTime())
      .slice(0, extra)
    for (const card of removable) await store.remove({ ...scope, id: card.id }, at)
  }

  return {
    async saveCard(input) {
      assertScope(input)
      assertCardToken(input.card)
      const at = now()
      const scope = { tenantKey: input.tenantKey, ownerRef: input.ownerRef }
      const tokenHash = hashCardToken(input.card.token)
      const active = await store.listActive(scope)
      // Mesmo cartão (mesmo token, ou mesma bandeira, final e validade no mesmo provedor): atualiza, não duplica.
      const same = active.find(
        (card) =>
          card.provider === input.card.provider &&
          (card.tokenHash === tokenHash ||
            (card.brand === input.card.brand &&
              card.last4 === input.card.last4 &&
              card.expiryMonth === input.card.expiryMonth &&
              card.expiryYear === input.card.expiryYear)),
      )
      let saved: StoredSavedCard
      if (same) {
        saved =
          (await store.replaceToken(
            { ...scope, id: same.id },
            {
              token: await seal(input.card.token, scope),
              tokenHash,
              providerCustomerId: input.card.providerCustomerId,
            },
            at,
          )) ?? same
      } else {
        saved = await store.insert(
          {
            ...scope,
            provider: input.card.provider,
            token: await seal(input.card.token, scope),
            tokenHash,
            providerCustomerId: input.card.providerCustomerId,
            brand: input.card.brand,
            last4: input.card.last4,
            expiryMonth: input.card.expiryMonth,
            expiryYear: input.card.expiryYear,
          },
          at,
        )
      }
      const hasDefault = active.some((card) => card.isDefault && card.id !== saved.id)
      if (input.makeDefault || !hasDefault) saved = (await store.setDefault({ ...scope, id: saved.id }, at)) ?? saved
      await trim(scope, at)
      return toView(saved, at)
    },

    async listCards(input) {
      assertScope(input)
      const at = now()
      const cards = await store.listActive(input)
      return cards.filter((card) => !input.provider || card.provider === input.provider).map((card) => toView(card, at))
    },

    async setDefaultCard(input) {
      const scope = { tenantKey: input.tenantKey, ownerRef: input.ownerRef, id: input.cardId }
      await findOrThrow(scope)
      const updated = await store.setDefault(scope, now())
      if (!updated) throw new SavedCardNotFoundError()
      return toView(updated, now())
    },

    async removeCard(input) {
      const scope = { tenantKey: input.tenantKey, ownerRef: input.ownerRef }
      const removed = await findOrThrow({ ...scope, id: input.cardId })
      const at = now()
      await store.remove({ ...scope, id: input.cardId }, at)
      if (!removed.isDefault) return
      // Saiu o padrão: o mais recente que sobrou assume.
      const [next] = await store.listActive(scope)
      if (next) await store.setDefault({ ...scope, id: next.id }, at)
    },

    async resolveCardSource(input) {
      const scope = { tenantKey: input.tenantKey, ownerRef: input.ownerRef }
      const card = await findOrThrow({ ...scope, id: input.cardId })
      const at = now()
      if (!card.token || isCardExpired(card, at)) throw new SavedCardNotFoundError()
      const token = tokenCipher ? await tokenCipher.open(card.token, scope) : card.token
      return {
        provider: card.provider,
        source: { kind: 'token', token, providerCustomerId: card.providerCustomerId },
        card: toView(card, at),
      }
    },

    async markCardUsed(input) {
      assertScope(input)
      await store.markUsed({ tenantKey: input.tenantKey, ownerRef: input.ownerRef, id: input.cardId }, now())
    },
  }
}

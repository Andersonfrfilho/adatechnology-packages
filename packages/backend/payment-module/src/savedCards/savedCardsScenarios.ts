/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cenários dos cartões salvos, rodados contra a memória e contra o Postgres.
 */

import { expect, it } from 'bun:test'

import { SavedCardNotFoundError } from '@adatechnology/payment-contracts'
import type { CardToken } from '@adatechnology/payment-contracts'

import { createSavedCardsModule } from './SavedCardsModule'
import type { SavedCardStore } from './SavedCardStore'

const NOW = new Date('2026-12-05T12:00:00Z')
const OWNER = { tenantKey: 'tenant-1', ownerRef: 'guest:1' }

export function cardToken(overrides: Partial<CardToken> = {}): CardToken {
  return {
    provider: 'asaas',
    token: `tok_${Math.random().toString(36).slice(2)}`,
    brand: 'mastercard',
    last4: '4242',
    expiryMonth: 7,
    expiryYear: 2030,
    providerCustomerId: 'cus_1',
    ...overrides,
  }
}

export function registerSavedCardScenarios(makeStore: () => Promise<SavedCardStore> | SavedCardStore): void {
  async function build(options: { sealed?: boolean; max?: number } = {}) {
    const store = await makeStore()
    const module = createSavedCardsModule({
      store,
      clock: { now: () => NOW },
      maxCardsPerOwner: options.max,
      tokenCipher: options.sealed
        ? { seal: (plain) => `sealed:${plain}`, open: (sealed) => sealed.replace(/^sealed:/, '') }
        : undefined,
    })
    return { store, module }
  }

  it('o primeiro cartão vira o padrão e a tela nunca vê o token', async () => {
    const { module } = await build()
    const view = await module.saveCard({ ...OWNER, card: cardToken({ token: 'tok_secret' }) })
    expect(view).toMatchObject({ brand: 'mastercard', last4: '4242', isDefault: true, isExpired: false })
    expect(JSON.stringify(view)).not.toContain('tok_secret')
    expect(JSON.stringify(await module.listCards(OWNER))).not.toContain('tok_secret')
  })

  it('o token fica selado no banco e volta aberto para cobrar', async () => {
    const { module, store } = await build({ sealed: true })
    const view = await module.saveCard({ ...OWNER, card: cardToken({ token: 'tok_abc', providerCustomerId: 'cus_9' }) })
    const stored = await store.findActive({ ...OWNER, id: view.id })
    expect(stored?.token).toBe('sealed:tok_abc')
    const resolved = await module.resolveCardSource({ ...OWNER, cardId: view.id })
    expect(resolved.source).toEqual({ kind: 'token', token: 'tok_abc', providerCustomerId: 'cus_9' })
    expect(resolved.provider).toBe('asaas')
  })

  it('o mesmo cartão salvo de novo não duplica, só troca o token', async () => {
    const { module } = await build()
    const first = await module.saveCard({ ...OWNER, card: cardToken({ token: 'tok_1' }) })
    const second = await module.saveCard({ ...OWNER, card: cardToken({ token: 'tok_2' }) })
    expect(second.id).toBe(first.id)
    expect(await module.listCards(OWNER)).toHaveLength(1)
    expect((await module.resolveCardSource({ ...OWNER, cardId: first.id })).source.token).toBe('tok_2')
  })

  it('padrão primeiro; trocar o padrão deixa só um', async () => {
    const { module } = await build()
    const first = await module.saveCard({ ...OWNER, card: cardToken() })
    const second = await module.saveCard({ ...OWNER, card: cardToken({ last4: '1111', brand: 'visa' }) })
    expect(second.isDefault).toBe(false)
    await module.setDefaultCard({ ...OWNER, cardId: second.id })
    const list = await module.listCards(OWNER)
    expect(list.map((card) => [card.id, card.isDefault])).toEqual([
      [second.id, true],
      [first.id, false],
    ])
  })

  it('remover o padrão promove outro e apaga o token', async () => {
    const { module, store } = await build()
    const first = await module.saveCard({ ...OWNER, card: cardToken() })
    const second = await module.saveCard({ ...OWNER, card: cardToken({ last4: '1111' }) })
    await module.removeCard({ ...OWNER, cardId: first.id })
    const list = await module.listCards(OWNER)
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ id: second.id, isDefault: true })
    expect(await store.findActive({ ...OWNER, id: first.id })).toBeNull()
    await expect(module.resolveCardSource({ ...OWNER, cardId: first.id })).rejects.toBeInstanceOf(
      SavedCardNotFoundError,
    )
  })

  it('cartão de outra pessoa ou de outra empresa não existe para quem pede', async () => {
    const { module } = await build()
    const card = await module.saveCard({ ...OWNER, card: cardToken() })
    for (const other of [
      { tenantKey: 'tenant-1', ownerRef: 'guest:2' },
      { tenantKey: 'tenant-2', ownerRef: 'guest:1' },
    ]) {
      await expect(module.resolveCardSource({ ...other, cardId: card.id })).rejects.toBeInstanceOf(
        SavedCardNotFoundError,
      )
      await expect(module.removeCard({ ...other, cardId: card.id })).rejects.toBeInstanceOf(SavedCardNotFoundError)
      expect(await module.listCards(other)).toHaveLength(0)
    }
    expect(await module.listCards(OWNER)).toHaveLength(1)
  })

  it('cartão vencido aparece marcado e não cobra', async () => {
    const { module } = await build()
    const card = await module.saveCard({ ...OWNER, card: cardToken({ expiryMonth: 11, expiryYear: 2026 }) })
    expect(card.isExpired).toBe(true)
    await expect(module.resolveCardSource({ ...OWNER, cardId: card.id })).rejects.toBeInstanceOf(SavedCardNotFoundError)
  })

  it('filtra pelo provedor e respeita o máximo por pessoa', async () => {
    const { module } = await build({ max: 2 })
    await module.saveCard({ ...OWNER, card: cardToken({ last4: '0001' }) })
    await module.saveCard({ ...OWNER, card: cardToken({ last4: '0002' }) })
    await module.saveCard({ ...OWNER, card: cardToken({ last4: '0003', provider: 'stripe' }) })
    const all = await module.listCards(OWNER)
    expect(all).toHaveLength(2)
    expect(all.some((card) => card.isDefault && card.last4 === '0001')).toBe(true)
    expect((await module.listCards({ ...OWNER, provider: 'stripe' })).map((card) => card.last4)).toEqual(['0003'])
  })

  it('marca quando o cartão foi usado', async () => {
    const { module } = await build()
    const card = await module.saveCard({ ...OWNER, card: cardToken() })
    await module.markCardUsed({ ...OWNER, cardId: card.id })
    expect((await module.listCards(OWNER))[0]?.lastUsedAt?.toISOString()).toBe(NOW.toISOString())
  })
}

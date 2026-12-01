/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import { whatsAppMessageSchema } from './webhook.types'

const BASE_MESSAGE = { id: 'wamid.1', from: '5511999990000', type: 'text', text: { body: 'oi' }, timestamp: '1' }

describe('whatsAppMessageSchema — referral de anúncio', () => {
  it('mantém referral e ctwa_clid', () => {
    const referral = {
      source_url: 'https://fb.me/anuncio',
      source_id: '120200000000',
      source_type: 'ad',
      headline: 'Promoção',
      body: 'Fale conosco',
      media_type: 'image',
      image_url: 'https://cdn.example/a.jpg',
      thumbnail_url: 'https://cdn.example/t.jpg',
      ctwa_clid: 'AR-click-id',
    }
    const parsed = whatsAppMessageSchema.parse({ ...BASE_MESSAGE, referral })
    expect(parsed.referral).toEqual(referral)
    expect(parsed.referral?.ctwa_clid).toBe('AR-click-id')
  })

  it('tolera chaves desconhecidas no referral', () => {
    const parsed = whatsAppMessageSchema.parse({
      ...BASE_MESSAGE,
      referral: { source_type: 'novo_tipo', ctwa_clid: 'x', campo_futuro: { a: 1 } },
    })
    expect(parsed.referral).toEqual({ source_type: 'novo_tipo', ctwa_clid: 'x', campo_futuro: { a: 1 } })
  })

  it('aceita referral vazio', () => {
    expect(whatsAppMessageSchema.parse({ ...BASE_MESSAGE, referral: {} }).referral).toEqual({})
  })

  it('mensagem sem referral segue igual', () => {
    const parsed = whatsAppMessageSchema.parse(BASE_MESSAGE)
    expect(parsed).toEqual(BASE_MESSAGE)
    expect('referral' in parsed).toBe(false)
  })
})

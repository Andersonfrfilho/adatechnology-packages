/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Tudo o que a Meta manda vira texto legível no transcript: reação, contato, botão de template, legenda de vídeo e
 * mensagem não suportada (apagada, enquete). Antes, essas chegavam sem texto e o painel desenhava um balão vazio.
 */

import { describe, expect, it } from 'bun:test'
import { whatsAppMessageSchema } from '@adatechnology/meta-whatsapp-contracts'

import { REACTION_REMOVED_CONTENT, UNSUPPORTED_MESSAGE_CONTENT } from '../inboundContent.constant'
import { extractContent, extractPayload } from './ReceiveWebhook.use-case'

const base = { id: 'wamid.1', from: '5516999999999', timestamp: '1764628185' }
const parse = (message: Record<string, unknown>) => whatsAppMessageSchema.parse({ ...base, ...message })

describe('tipos de mensagem de entrada', () => {
  it('reação: o emoji e a mensagem marcada; tirar a reação também aparece', () => {
    const reaction = parse({ type: 'reaction', reaction: { message_id: 'wamid.alvo', emoji: '👍' } })
    expect(extractContent(reaction)).toBe('Reagiu com 👍')
    expect(extractPayload(reaction)).toEqual({ reaction: { messageId: 'wamid.alvo', emoji: '👍' } })
    expect(extractContent(parse({ type: 'reaction', reaction: { message_id: 'wamid.alvo', emoji: '' } }))).toBe(
      REACTION_REMOVED_CONTENT,
    )
  })

  it('contato compartilhado: nome e telefone de cada um', () => {
    const contacts = parse({
      type: 'contacts',
      contacts: [{ name: { formatted_name: 'Ana Souza' }, phones: [{ phone: '+55 16 99999-0000' }] }],
    })
    expect(extractContent(contacts)).toBe('👤 Ana Souza · +55 16 99999-0000')
    expect(extractPayload(contacts)?.['contacts']).toBeDefined()
  })

  it('não suportada (apagada, enquete): aviso legível em vez de vazio', () => {
    const unsupported = parse({ type: 'unsupported', errors: [{ code: 131051, title: 'Message type unknown' }] })
    expect(extractContent(unsupported)).toBe(UNSUPPORTED_MESSAGE_CONTENT)
    expect(extractPayload(unsupported)).toEqual({
      unsupported: { errors: [{ code: 131051, title: 'Message type unknown' }] },
    })
  })

  it('botão de template e legenda de vídeo viram o texto', () => {
    expect(extractContent(parse({ type: 'button', button: { text: 'Quero reservar', payload: 'reserve' } }))).toBe(
      'Quero reservar',
    )
    expect(
      extractContent(parse({ type: 'video', video: { id: 'm1', mime_type: 'video/mp4', caption: 'Olha o lugar' } })),
    ).toBe('Olha o lugar')
  })
})

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import { createResendEmailProvider } from './ResendEmailProvider'
import type { ResendClientLike } from './ResendClient'

function fakeResend(send: ResendClientLike['emails']['send']): ResendClientLike {
  return { emails: { send } }
}

const params = { to: 'cliente@example.com', subject: 'Oi', html: '<p>Oi</p>', text: 'Oi' }

describe('createResendEmailProvider', () => {
  it('envia e devolve o id do provedor', async () => {
    const provider = createResendEmailProvider({
      from: 'contato@ada.tech',
      client: fakeResend(async () => ({ data: { id: 'email_123' }, error: null })),
    })

    const result = await provider.send(params)

    expect(result).toEqual({ outcome: 'sent', providerMessageId: 'email_123' })
  })

  it('a Resend não lança em erro de negócio — o driver lê error.name, não uma exceção', async () => {
    const provider = createResendEmailProvider({
      from: 'contato@ada.tech',
      client: fakeResend(async () => ({
        data: null,
        error: { name: 'rate_limit_exceeded', message: 'slow down', statusCode: 429 },
      })),
    })

    const result = await provider.send(params)

    expect(result).toEqual({ outcome: 'retriable', errorCode: 'rate_limit_exceeded' })
  })

  it('classifica validação/config como permanent', async () => {
    const provider = createResendEmailProvider({
      from: 'contato@ada.tech',
      client: fakeResend(async () => ({
        data: null,
        error: { name: 'invalid_from_address', message: 'bad from', statusCode: 422 },
      })),
    })

    expect((await provider.send(params)).outcome).toBe('permanent')
  })

  it('classifica statusCode >= 500 como retriable mesmo com nome desconhecido', async () => {
    const provider = createResendEmailProvider({
      from: 'contato@ada.tech',
      client: fakeResend(async () => ({
        data: null,
        error: { name: 'application_error', message: 'boom', statusCode: 500 },
      })),
    })

    expect((await provider.send(params)).outcome).toBe('retriable')
  })

  it('sem apiKey e sem client, falha no boot em vez de na primeira notificação', async () => {
    const provider = createResendEmailProvider({ from: 'contato@ada.tech' })

    await expect(provider.send(params)).rejects.toThrow()
  })

  it('anexo com contentId segue como inline (contentId do SDK do Resend) e o comum não leva a chave', async () => {
    const sent: unknown[] = []
    const provider = createResendEmailProvider({
      from: 'contato@ada.tech',
      client: fakeResend(async (message) => {
        sent.push(message)
        return { data: { id: 'email_1' }, error: null }
      }),
    })
    const fetchStub = (async () => new Response(new Uint8Array([1, 2, 3]))) as unknown as typeof fetch
    const original = globalThis.fetch
    globalThis.fetch = fetchStub
    try {
      await provider.send({
        ...params,
        attachments: [
          { filename: 'logo.png', contentType: 'image/png', url: 'http://localhost/logo', contentId: 'logo' },
          { filename: 'nota.pdf', contentType: 'application/pdf', url: 'http://localhost/nota' },
        ],
      })
    } finally {
      globalThis.fetch = original
    }
    const attachments = (sent[0] as { attachments: Record<string, unknown>[] }).attachments
    expect(attachments[0]).toMatchObject({ filename: 'logo.png', contentId: 'logo' })
    expect(attachments[1]).not.toHaveProperty('contentId')
  })
})

describe('createResendEmailProvider — tags e cabeçalhos', () => {
  it('repassa tags (valor saneado para o que a Resend aceita) e cabeçalhos', async () => {
    let received: Parameters<ResendClientLike['emails']['send']>[0] | undefined
    const provider = createResendEmailProvider({
      from: 'contato@ada.tech',
      client: fakeResend(async (message) => {
        received = message
        return { data: { id: 'email_1' }, error: null }
      }),
    })

    await provider.send({
      ...params,
      tags: { env: 'staging', template: 'guest.reservation_confirmed' },
      headers: { 'X-Environment': 'staging' },
    })

    expect(received?.tags).toEqual([
      { name: 'env', value: 'staging' },
      { name: 'template', value: 'guest_reservation_confirmed' },
    ])
    expect(received?.headers).toEqual({ 'X-Environment': 'staging' })
  })

  it('sem tags nem cabeçalhos não envia os campos', async () => {
    let received: Parameters<ResendClientLike['emails']['send']>[0] | undefined
    const provider = createResendEmailProvider({
      from: 'contato@ada.tech',
      client: fakeResend(async (message) => {
        received = message
        return { data: { id: 'email_1' }, error: null }
      }),
    })

    await provider.send(params)

    expect(received && 'tags' in received).toBe(false)
    expect(received && 'headers' in received).toBe(false)
  })
})

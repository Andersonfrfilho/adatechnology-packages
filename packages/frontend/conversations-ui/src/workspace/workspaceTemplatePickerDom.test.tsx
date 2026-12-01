/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Janela de 24 h fechada: a atendente escolhe o modelo da conversa (texto como o cliente vai ler) e envia por ele.
 */

import { act } from 'react'

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'

import { setupDom, wait, type DomHarness } from '../domHarness.test-helper'
import { ConversationsProvider } from '../providers/ConversationsProvider'
import type { ConversationSummary } from '../providers/types'
import { createMockConversationsApi } from '../preview/createMockConversationsApi'
import { createMockSSEProvider } from '../preview/createMockSSEProvider'
import { createPreviewStore } from '../preview/previewStore'
import { ConversationsWorkspace } from './ConversationsWorkspace'

let harness: DomHarness

beforeAll(async () => {
  harness = await setupDom()
})

afterAll(() => harness.teardown())

const EXPIRED: ConversationSummary = {
  id: '5500900001234', whatsappNumber: '5500900001234', clientName: 'Maria Exemplo', lastContent: 'oi', lastDirection: 'inbound',
  lastAt: '2026-11-20T10:00:00.000Z', lastInboundAt: '2026-11-20T10:00:00.000Z', mode: 'human', assignedUserId: 'agent-1',
  waitingHuman: false, unread: 0, currentState: 'human_handling',
}

const buttonNamed = (container: HTMLElement, name: string): HTMLButtonElement | undefined =>
  Array.from(container.querySelectorAll('button')).find((button) => button.textContent?.trim() === name)

describe('modelo para voltar a falar com o cliente', () => {
  it('lista os modelos da conversa com o texto e envia o escolhido', async () => {
    const store = createPreviewStore({ conversations: [EXPIRED], messages: {} })
    const api = createMockConversationsApi({ store, latencyMs: 0 })
    const asked: (string | undefined)[] = []
    const sent: { conversationId: string; templateName?: string | undefined }[] = []
    const { container, unmount } = harness.mount(
      <ConversationsProvider
        api={{
          ...api,
          listTemplates: async (conversationId?: string) => {
            asked.push(conversationId)
            return [{ name: 'reserva_recebida', language: 'pt_BR', status: 'APPROVED', category: 'UTILITY', bodyText: 'Oi, Maria! Recebemos seu pedido RES-TESTE1.' }]
          },
          sendTemplate: async (conversationId, data) => {
            sent.push({ conversationId, templateName: data.templateName })
          },
        }}
        sse={createMockSSEProvider({ store })}
      >
        <ConversationsWorkspace initialConversationId={EXPIRED.id} />
      </ConversationsProvider>,
    )
    await wait(10)
    const open = Array.from(container.querySelectorAll('button')).find((button) => button.textContent?.includes('Template'))
    await act(async () => open?.click())
    await wait(10)
    expect(asked).toEqual([EXPIRED.id])
    expect(container.textContent).toContain('Oi, Maria! Recebemos seu pedido RES-TESTE1.')
    await act(async () => buttonNamed(container, 'Enviar modelo')?.click())
    await wait(10)
    expect(sent).toEqual([{ conversationId: EXPIRED.id, templateName: 'reserva_recebida' }])
    expect(container.querySelector('[aria-label="Voltar a falar com o cliente"]')).toBeNull()
    unmount()
  })
})

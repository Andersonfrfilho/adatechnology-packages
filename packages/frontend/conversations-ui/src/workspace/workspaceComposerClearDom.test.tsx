/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * O campo de resposta é controlado pelo rascunho do painel: depois de um envio que passou ele fica vazio;
 * depois de uma falha, o texto do atendente fica.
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

const CONVERSATION: ConversationSummary = {
  id: '5511955554444', whatsappNumber: '5511955554444', clientName: 'Maria Exemplo', lastContent: 'oi', lastDirection: 'inbound',
  lastAt: new Date().toISOString(), lastInboundAt: new Date().toISOString(), mode: 'human', assignedUserId: 'agent-1',
  waitingHuman: false, unread: 0, currentState: 'human_handling',
}

function mountWorkspace(params: { readonly failSend?: boolean }) {
  const store = createPreviewStore({ conversations: [CONVERSATION], messages: {} })
  const api = createMockConversationsApi({ store, latencyMs: 0 })
  const sendMessage = params.failSend ? async () => { throw new Error('Falha de rede') } : api.sendMessage
  return harness.mount(
    <ConversationsProvider api={{ ...api, sendMessage }} sse={createMockSSEProvider({ store })}>
      <ConversationsWorkspace initialConversationId={CONVERSATION.id} />
    </ConversationsProvider>,
  )
}

async function typeAndSend(container: HTMLElement, text: string): Promise<HTMLTextAreaElement> {
  const field = container.querySelector('.cv-workspace-pane textarea') as HTMLTextAreaElement
  await act(async () => {
    const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
    setValue?.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => {
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  })
  await wait(10)
  return field
}

describe('campo de resposta depois do envio', () => {
  it('fica vazio quando a mensagem saiu', async () => {
    const { container, unmount } = mountWorkspace({})
    await wait(10)
    const field = await typeAndSend(container, 'Bom dia, Maria!')
    expect(field.value).toBe('')
    unmount()
  })

  it('guarda o texto quando o envio falhou', async () => {
    const { container, unmount } = mountWorkspace({ failSend: true })
    await wait(10)
    const field = await typeAndSend(container, 'Bom dia, Maria!')
    expect(field.value).toBe('Bom dia, Maria!')
    unmount()
  })
})

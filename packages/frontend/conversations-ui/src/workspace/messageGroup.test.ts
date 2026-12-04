import { describe, expect, it } from 'bun:test'

import { senderNameOf, startsMessageGroup } from './messageGroup'

describe('startsMessageGroup', () => {
  it('abre bloco na primeira mensagem e quando o remetente muda', () => {
    expect(startsMessageGroup(undefined, { sender: 'agent', agentName: 'Ana' })).toBe(true)
    expect(startsMessageGroup({ sender: 'bot' }, { sender: 'agent', agentName: 'Ana' })).toBe(true)
  })

  it('separa duas pessoas da equipe e junta a mesma pessoa', () => {
    expect(startsMessageGroup({ sender: 'agent', agentName: 'Ana' }, { sender: 'agent', agentName: 'Bruno' })).toBe(
      true,
    )
    expect(startsMessageGroup({ sender: 'agent', agentName: 'Ana' }, { sender: 'agent', agentName: 'Ana' })).toBe(false)
    expect(startsMessageGroup({ sender: 'customer' }, { sender: 'customer' })).toBe(false)
  })
})

describe('senderNameOf', () => {
  it('mostra o nome só de quem é da equipe', () => {
    expect(senderNameOf({ sender: 'agent', agentName: 'Ana' })).toBe('Ana')
    expect(senderNameOf({ sender: 'agent', agentName: null })).toBeUndefined()
    expect(senderNameOf({ sender: 'bot', agentName: 'Ana' })).toBeUndefined()
  })
})

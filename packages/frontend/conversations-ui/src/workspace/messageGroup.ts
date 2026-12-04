/**
 * Quem assina cada bloco de mensagens do transcript.
 *
 * Duas pessoas da equipe respondendo em seguida são dois blocos: juntar as duas sob o nome da
 * primeira atribuiria a resposta a quem não escreveu, e saber quem respondeu é o motivo do nome.
 */

import type { MessagePayload } from '../types'

type GroupedMessage = Pick<MessagePayload, 'sender' | 'agentName'>

export function startsMessageGroup(previous: GroupedMessage | undefined, message: GroupedMessage): boolean {
  if (!previous || previous.sender !== message.sender) return true
  return message.sender === 'agent' && (previous.agentName ?? null) !== (message.agentName ?? null)
}

/** O nome que a bolha da equipe mostra; ausente, a bolha usa o rótulo genérico. */
export function senderNameOf(message: GroupedMessage): string | undefined {
  return message.sender === 'agent' && message.agentName ? message.agentName : undefined
}

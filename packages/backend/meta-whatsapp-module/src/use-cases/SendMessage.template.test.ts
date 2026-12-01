import { describe, expect, it } from 'bun:test'
import type { ChannelAdapterInterface } from '@adatechnology/meta-whatsapp-contracts'

import { SendMessageUseCase } from './SendMessage.use-case'
import type { LogMessageParams, LogMessageUseCase } from './LogMessage.use-case'
import type { SessionRepository } from '../repositories/SessionRepository'
import type { MessageRow } from '../schema/schema'

function buildUseCase() {
  const logged: LogMessageParams[] = []
  const channel = { sendTemplate: async () => ({ externalMessageId: 'wamid.1' }) } as unknown as ChannelAdapterInterface
  const logMessage = {
    execute: async (params: LogMessageParams) => {
      logged.push(params)
      return { id: 'msg-1' } as MessageRow
    },
  } as unknown as LogMessageUseCase
  return { useCase: new SendMessageUseCase(channel, {} as SessionRepository, logMessage), logged }
}

const base = {
  companyId: 'c1',
  whatsappNumber: '5511999990000',
  templateName: 'reserva_recebida',
  bodyParameters: ['Paula', 'RES-1'],
  sender: 'agent' as const,
  startState: 'start',
}

describe('modelo no transcript', () => {
  it('com o texto renderizado, o transcript mostra o que o cliente leu, e o nome fica no payload', async () => {
    const { useCase, logged } = buildUseCase()
    await useCase.sendTemplate({ ...base, renderedBody: 'Oi, Paula! Recebemos seu pedido *RES-1*.' })
    expect(logged[0]?.content).toBe('Oi, Paula! Recebemos seu pedido *RES-1*.')
    expect(logged[0]?.payload).toEqual({
      templateName: 'reserva_recebida',
      bodyParameters: ['Paula', 'RES-1'],
      renderedBody: 'Oi, Paula! Recebemos seu pedido *RES-1*.',
    })
  })

  it('sem o texto, continua o nome do modelo', async () => {
    const { useCase, logged } = buildUseCase()
    await useCase.sendTemplate(base)
    expect(logged[0]?.content).toBe('reserva_recebida')
  })
})

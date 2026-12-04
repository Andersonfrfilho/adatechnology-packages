/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import type { InboundReferralParams, WhatsAppMessage } from '@adatechnology/meta-whatsapp-contracts'
import { InboundEffectsDispatcher } from './inboundDispatch'
import type { SessionRepository } from '../repositories/SessionRepository'
import type { SessionRow } from '../schema/schema'

const REFERRAL = { source_type: 'ad', source_id: '123', ctwa_clid: 'click-1' }

function messageWith(referral?: typeof REFERRAL): WhatsAppMessage {
  return {
    from: '5511999990000',
    id: 'wamid.1',
    timestamp: '1',
    type: 'text',
    text: { body: 'oi' },
    ...(referral ? { referral } : {}),
  } as WhatsAppMessage
}

function setup(params: { mode: string; withSession?: boolean; referral?: typeof REFERRAL }) {
  const received: WhatsAppMessage[] = []
  const referrals: InboundReferralParams[] = []
  const now = new Date()
  const row = {
    whatsappNumber: '5511999990000',
    mode: params.mode,
    context: {},
    lastActivity: now,
    createdAt: now,
    updatedAt: now,
  } as unknown as SessionRow
  const dispatcher = new InboundEffectsDispatcher({
    sessionRepository: {
      getContext: async () => (params.withSession === false ? null : row),
    } as unknown as SessionRepository,
    hooks: {
      onMessageReceived: async (message) => {
        received.push(message)
        return { outcome: 'continue' }
      },
      onReferralReceived: async (input) => {
        referrals.push(input)
      },
    },
  })
  const run = () =>
    dispatcher.runMessageEffects({
      kind: 'message',
      companyId: 'c',
      message: messageWith(params.referral),
      savedMessageId: 'm',
      profileName: 'Ana',
      receivedAt: 0,
    })
  return { run, received, referrals }
}

describe('InboundEffectsDispatcher — onReferralReceived', () => {
  it('calls the hook in bot mode and the message carries the referral', async () => {
    const { run, received, referrals } = setup({ mode: 'bot', referral: REFERRAL })
    await run()
    expect(referrals).toHaveLength(1)
    expect(referrals[0]?.referral).toEqual(REFERRAL)
    expect(referrals[0]?.companyId).toBe('c')
    expect(referrals[0]?.contact).toEqual({ profileName: 'Ana' })
    expect(referrals[0]?.session?.mode).toBe('bot')
    expect(received[0]?.referral).toEqual(REFERRAL)
  })

  it('calls the hook in human mode, where onMessageReceived is skipped', async () => {
    const { run, received, referrals } = setup({ mode: 'human', referral: REFERRAL })
    await run()
    expect(received).toHaveLength(0)
    expect(referrals).toHaveLength(1)
    expect(referrals[0]?.session?.mode).toBe('human')
  })

  it('calls the hook with a null session when none is stored', async () => {
    const { run, referrals } = setup({ mode: 'bot', withSession: false, referral: REFERRAL })
    await run()
    expect(referrals[0]?.session).toBeNull()
  })

  it('does not call the hook for a message without referral', async () => {
    const { run, received, referrals } = setup({ mode: 'bot' })
    await run()
    expect(referrals).toHaveLength(0)
    expect(received).toHaveLength(1)
  })
})

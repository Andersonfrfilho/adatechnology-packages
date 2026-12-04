/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import { CHANNEL_BOOKING_STATUS, type ChannelBooking } from '@adatechnology/scheduling-contracts'

import { nextPushWindow } from './nextPushWindow'
import { planBookingSync } from './planBookingSync'
import type { KnownChannelBooking } from './planBookingSync.types'

function booking(overrides: Partial<ChannelBooking> = {}): ChannelBooking {
  return {
    externalBookingId: '1',
    externalRoomId: '10',
    channel: 'booking_com',
    status: CHANNEL_BOOKING_STATUS.CONFIRMED,
    checkIn: '2027-01-06',
    checkOut: '2027-01-10',
    adults: 2,
    children: 0,
    ...overrides,
  }
}
const KNOWN: KnownChannelBooking = {
  externalBookingId: '1',
  status: 'active',
  checkIn: '2027-01-06',
  checkOut: '2027-01-10',
  externalRoomId: '10',
}

describe('planBookingSync', () => {
  it('creates an unknown confirmed booking', () => {
    expect(planBookingSync({ external: [booking()], known: [] }).map((action) => action.kind)).toEqual(['create'])
  })

  it('ignores an unchanged booking, so applying the plan twice does nothing', () => {
    const [action] = planBookingSync({ external: [booking()], known: [KNOWN] })
    expect(action).toMatchObject({ kind: 'ignore', reason: 'unchanged' })
  })

  it('updates when dates or room changed', () => {
    expect(planBookingSync({ external: [booking({ checkOut: '2027-01-11' })], known: [KNOWN] })[0]?.kind).toBe('update')
    expect(planBookingSync({ external: [booking({ externalRoomId: '11' })], known: [KNOWN] })[0]?.kind).toBe('update')
  })

  it('cancels a known active booking and ignores the repeats', () => {
    const cancelled = booking({ status: CHANNEL_BOOKING_STATUS.CANCELLED })
    expect(planBookingSync({ external: [cancelled], known: [KNOWN] })[0]?.kind).toBe('cancel')
    expect(planBookingSync({ external: [cancelled], known: [{ ...KNOWN, status: 'cancelled' }] })[0]).toMatchObject({
      kind: 'ignore',
      reason: 'already_cancelled',
    })
    expect(planBookingSync({ external: [cancelled], known: [] })[0]).toMatchObject({
      kind: 'ignore',
      reason: 'unknown_cancelled',
    })
  })

  it('does not reopen a booking the team cancelled here', () => {
    expect(planBookingSync({ external: [booking()], known: [{ ...KNOWN, status: 'cancelled' }] })[0]).toMatchObject({
      kind: 'ignore',
      reason: 'cancelled_locally',
    })
  })

  it('ignores blocked and pending explicitly', () => {
    const actions = planBookingSync({
      external: [
        booking({ externalBookingId: '2', status: CHANNEL_BOOKING_STATUS.BLOCKED }),
        booking({ externalBookingId: '3', status: CHANNEL_BOOKING_STATUS.PENDING }),
      ],
      known: [],
    })
    expect(actions.map((action) => (action.kind === 'ignore' ? action.reason : action.kind))).toEqual([
      'blocked',
      'pending',
    ])
  })

  it('keeps the most recent copy of a booking sent twice', () => {
    const older = booking({ checkOut: '2027-01-09', modifiedAt: new Date('2027-01-01T10:00:00Z') })
    const newer = booking({ checkOut: '2027-01-11', modifiedAt: new Date('2027-01-01T11:00:00Z') })
    const actions = planBookingSync({ external: [newer, older], known: [] })
    expect(actions).toHaveLength(1)
    expect(actions[0]).toMatchObject({ kind: 'create', booking: { checkOut: '2027-01-11' } })
  })
})

describe('nextPushWindow', () => {
  it('puts changes of the same minute in one bucket and runs one window later', () => {
    const first = nextPushWindow({ now: new Date('2027-01-01T10:00:05Z') })
    const second = nextPushWindow({ now: new Date('2027-01-01T10:00:55Z') })
    expect(first.bucket).toBe(second.bucket)
    expect(first.runAt.toISOString()).toBe('2027-01-01T10:01:00.000Z')
    expect(nextPushWindow({ now: new Date('2027-01-01T10:01:00Z') }).bucket).toBe(first.bucket + 1)
  })
})

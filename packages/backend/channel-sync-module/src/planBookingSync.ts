/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { CHANNEL_BOOKING_STATUS, type ChannelBooking } from '@adatechnology/scheduling-contracts'

import {
  BOOKING_SYNC_IGNORE_REASON,
  type BookingSyncAction,
  type BookingSyncIgnoreReason,
  type KnownChannelBooking,
  type PlanBookingSyncParams,
} from './planBookingSync.types'

function ignore(booking: ChannelBooking, reason: BookingSyncIgnoreReason): BookingSyncAction {
  return { kind: 'ignore', booking, reason }
}

function isUnchanged(booking: ChannelBooking, known: KnownChannelBooking): boolean {
  return (
    booking.checkIn === known.checkIn &&
    booking.checkOut === known.checkOut &&
    booking.externalRoomId === known.externalRoomId
  )
}

// A mesma reserva pode vir duas vezes (webhook e reconciliação na mesma rodada): vale a mais recente.
function keepLatestPerBooking(external: readonly ChannelBooking[]): ChannelBooking[] {
  const latest = new Map<string, ChannelBooking>()
  for (const booking of external) {
    const current = latest.get(booking.externalBookingId)
    if (!current || (booking.modifiedAt?.getTime() ?? 0) >= (current.modifiedAt?.getTime() ?? 0)) {
      latest.set(booking.externalBookingId, booking)
    }
  }
  return [...latest.values()]
}

function planConfirmed(booking: ChannelBooking, known: KnownChannelBooking | undefined): BookingSyncAction {
  if (!known) return { kind: 'create', booking }
  if (known.status === 'cancelled') return ignore(booking, BOOKING_SYNC_IGNORE_REASON.CANCELLED_LOCALLY)
  if (isUnchanged(booking, known)) return ignore(booking, BOOKING_SYNC_IGNORE_REASON.UNCHANGED)
  return { kind: 'update', booking, previous: known }
}

function planCancelled(booking: ChannelBooking, known: KnownChannelBooking | undefined): BookingSyncAction {
  if (!known) return ignore(booking, BOOKING_SYNC_IGNORE_REASON.UNKNOWN_CANCELLED)
  if (known.status === 'cancelled') return ignore(booking, BOOKING_SYNC_IGNORE_REASON.ALREADY_CANCELLED)
  return { kind: 'cancel', booking, previous: known }
}

/**
 * Decide, para cada reserva vinda do portal, o que o produto faz com ela. Pura e idempotente: aplicar as ações e
 * rodar de novo com o estado novo não devolve ação nenhuma além de `ignore`.
 */
export function planBookingSync(params: PlanBookingSyncParams): BookingSyncAction[] {
  const knownById = new Map(params.known.map((known) => [known.externalBookingId, known]))
  return keepLatestPerBooking(params.external).map((booking) => {
    const known = knownById.get(booking.externalBookingId)
    if (booking.status === CHANNEL_BOOKING_STATUS.CONFIRMED) return planConfirmed(booking, known)
    if (booking.status === CHANNEL_BOOKING_STATUS.CANCELLED) return planCancelled(booking, known)
    if (booking.status === CHANNEL_BOOKING_STATUS.BLOCKED) return ignore(booking, BOOKING_SYNC_IGNORE_REASON.BLOCKED)
    return ignore(booking, BOOKING_SYNC_IGNORE_REASON.PENDING)
  })
}

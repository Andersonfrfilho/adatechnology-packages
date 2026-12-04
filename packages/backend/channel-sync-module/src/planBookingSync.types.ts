/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ChannelBooking, CivilDate } from '@adatechnology/scheduling-contracts'

/** O que o produto já tem guardado de uma reserva do portal. `cancelled` = encerrada aí (cancelada, recusada ou expirada). */
export type KnownChannelBooking = {
  readonly externalBookingId: string
  readonly status: 'active' | 'cancelled'
  readonly checkIn: CivilDate
  readonly checkOut: CivilDate
  readonly externalRoomId: string
}

export const BOOKING_SYNC_IGNORE_REASON = {
  UNCHANGED: 'unchanged',
  /** Pedido ainda não aceito: não segura datas. */
  PENDING: 'pending',
  /** Bloqueio feito no channel manager, sem hóspede: o produto decide se o espelha como bloqueio próprio. */
  BLOCKED: 'blocked',
  UNKNOWN_CANCELLED: 'unknown_cancelled',
  ALREADY_CANCELLED: 'already_cancelled',
  /** A equipe cancelou aqui e o portal ainda a mostra confirmada: não reabrir sozinho. */
  CANCELLED_LOCALLY: 'cancelled_locally',
} as const
export type BookingSyncIgnoreReason = (typeof BOOKING_SYNC_IGNORE_REASON)[keyof typeof BOOKING_SYNC_IGNORE_REASON]

export type BookingSyncAction =
  | { readonly kind: 'create'; readonly booking: ChannelBooking }
  | { readonly kind: 'update'; readonly booking: ChannelBooking; readonly previous: KnownChannelBooking }
  | { readonly kind: 'cancel'; readonly booking: ChannelBooking; readonly previous: KnownChannelBooking }
  | { readonly kind: 'ignore'; readonly booking: ChannelBooking; readonly reason: BookingSyncIgnoreReason }

export type PlanBookingSyncParams = {
  readonly external: readonly ChannelBooking[]
  readonly known: readonly KnownChannelBooking[]
}

export type PushWindow = {
  /** Número do balde (`floor(now / janela)`): serve de chave de idempotência para fundir várias mudanças num envio só. */
  readonly bucket: number
  readonly runAt: Date
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Tradução entre o formato da porta e o da Beds24. Funções puras.
 */

import {
  BOOKING_CHANNEL,
  CHANNEL_BOOKING_STATUS,
  CHANNEL_SYNC_ERROR_CODES,
  ChannelSyncError,
} from '@adatechnology/scheduling-contracts'
import type {
  BookingChannel,
  ChannelBooking,
  ChannelBookingGuest,
  ChannelBookingStatus,
  ChannelDayInventory,
} from '@adatechnology/scheduling-contracts'

import { BEDS24_OVERRIDE } from './beds24Constants'
import type { Beds24Override } from './beds24Constants'
import type { Beds24Booking } from './beds24Schemas'

const CIVIL_DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 86_400_000

export type Beds24CalendarRange = Record<string, string | number> & { readonly from: string; readonly to: string }

function rejectDay(message: string): ChannelSyncError {
  return new ChannelSyncError({ message, code: CHANNEL_SYNC_ERROR_CODES.REJECTED, isTemporary: false })
}

function nextCivilDate(date: string): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10)
}

function overrideFor(day: ChannelDayInventory): Beds24Override {
  if (day.closed) return BEDS24_OVERRIDE.BLACKOUT
  if (day.closedToArrival && day.closedToDeparture) return BEDS24_OVERRIDE.NO_CHECK_IN_OR_OUT
  if (day.closedToArrival) return BEDS24_OVERRIDE.NO_CHECK_IN
  if (day.closedToDeparture) return BEDS24_OVERRIDE.NO_CHECK_OUT
  return BEDS24_OVERRIDE.NONE
}

/** Campos de um dia no calendário da Beds24. `numAvail` vai sempre: trocar `blackout` por `none` sem ele reabre tudo. */
function dayFields(day: ChannelDayInventory, priceSlot: number): Record<string, string | number> {
  if (!CIVIL_DATE.test(day.date) || Number.isNaN(Date.parse(`${day.date}T00:00:00Z`))) {
    throw rejectDay(`data inválida no inventário: ${day.date}`)
  }
  if (!Number.isInteger(day.available) || day.available < 0) throw rejectDay(`disponibilidade inválida em ${day.date}`)
  const fields: Record<string, string | number> = {
    numAvail: day.closed ? 0 : day.available,
    override: overrideFor(day),
  }
  if (day.priceCents !== undefined) {
    if (!Number.isInteger(day.priceCents) || day.priceCents < 0) throw rejectDay(`preço inválido em ${day.date}`)
    fields[`price${priceSlot}`] = day.priceCents / 100
  }
  if (day.minStay !== undefined) fields.minStay = day.minStay
  if (day.maxStay !== undefined) fields.maxStay = day.maxStay
  return fields
}

function sameFields(left: Record<string, string | number>, right: Record<string, string | number>): boolean {
  const leftKeys = Object.keys(left)
  if (leftKeys.length !== Object.keys(right).length) return false
  return leftKeys.every((key) => left[key] === right[key])
}

/** Junta dias seguidos com os mesmos valores numa faixa `from`–`to`: menos dados e menos créditos. */
export function toCalendarRanges(params: {
  readonly days: readonly ChannelDayInventory[]
  readonly priceSlot: number
}): Beds24CalendarRange[] {
  const sorted = [...params.days].sort((left, right) => left.date.localeCompare(right.date))
  const ranges: Beds24CalendarRange[] = []
  let current: { from: string; to: string; fields: Record<string, string | number> } | undefined
  for (const day of sorted) {
    const fields = dayFields(day, params.priceSlot)
    if (current && current.to === day.date) throw rejectDay(`dia repetido no inventário: ${day.date}`)
    if (current && nextCivilDate(current.to) === day.date && sameFields(current.fields, fields)) {
      current.to = day.date
      continue
    }
    if (current) ranges.push({ from: current.from, to: current.to, ...current.fields })
    current = { from: day.date, to: day.date, fields }
  }
  if (current) ranges.push({ from: current.from, to: current.to, ...current.fields })
  return ranges
}

const CHANNEL_BY_BEDS24_CODE: Readonly<Record<string, BookingChannel>> = {
  booking: BOOKING_CHANNEL.BOOKING_COM,
  airbnb: BOOKING_CHANNEL.AIRBNB,
  airbnbical: BOOKING_CHANNEL.AIRBNB,
  expedia: BOOKING_CHANNEL.EXPEDIA,
  despegar: BOOKING_CHANNEL.DESPEGAR,
  vrbo: BOOKING_CHANNEL.VRBO,
  vrboical: BOOKING_CHANNEL.VRBO,
  direct: BOOKING_CHANNEL.DIRECT,
  bookingpage: BOOKING_CHANNEL.DIRECT,
}

const STATUS_BY_BEDS24_CODE: Readonly<Record<string, ChannelBookingStatus>> = {
  confirmed: CHANNEL_BOOKING_STATUS.CONFIRMED,
  new: CHANNEL_BOOKING_STATUS.CONFIRMED,
  request: CHANNEL_BOOKING_STATUS.PENDING,
  inquiry: CHANNEL_BOOKING_STATUS.PENDING,
  cancelled: CHANNEL_BOOKING_STATUS.CANCELLED,
  black: CHANNEL_BOOKING_STATUS.BLOCKED,
}

function parseBeds24Time(value: string | null | undefined): Date | undefined {
  if (!value) return undefined
  // A Beds24 manda `YYYY-MM-DDTHH:MM:SSZ` ou sem fuso (UTC).
  const parsed = Date.parse(/[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value}Z`)
  return Number.isNaN(parsed) ? undefined : new Date(parsed)
}

function filled(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

/** Nome, e-mail e telefone (celular primeiro). Sem a permissão `bookings-personal` a Beds24 não manda nada. */
function toGuest(booking: Beds24Booking): ChannelBookingGuest | undefined {
  const name = filled([booking.firstName, booking.lastName].map(filled).filter(Boolean).join(' '))
  const email = filled(booking.email)
  const phone = filled(booking.mobile) ?? filled(booking.phone)
  if (!name && !email && !phone) return undefined
  return { name, email, phone }
}

export function toChannelBooking(booking: Beds24Booking): ChannelBooking {
  const channelCode = booking.channel?.toLowerCase()
  const channel = (channelCode ? CHANNEL_BY_BEDS24_CODE[channelCode] : undefined) ?? BOOKING_CHANNEL.OTHER
  return {
    externalBookingId: String(booking.id),
    externalRoomId: String(booking.roomId),
    externalUnitId: booking.unitId ? String(booking.unitId) : undefined,
    channel,
    channelRaw: channel === BOOKING_CHANNEL.OTHER ? (booking.channel ?? booking.apiSource ?? undefined) : undefined,
    channelReference: booking.apiReference || undefined,
    status: STATUS_BY_BEDS24_CODE[booking.status] ?? CHANNEL_BOOKING_STATUS.PENDING,
    checkIn: booking.arrival,
    checkOut: booking.departure,
    adults: booking.numAdult ?? 0,
    children: booking.numChild ?? 0,
    totalCents: booking.price === null || booking.price === undefined ? undefined : Math.round(booking.price * 100),
    bookedAt: parseBeds24Time(booking.bookingTime),
    modifiedAt: parseBeds24Time(booking.modifiedTime),
    guest: toGuest(booking),
  }
}

/** `modifiedFrom` da Beds24 é `YYYY-MM-DDTHH:MM:SS` em UTC, sem fuso e sem milissegundos. */
export function toBeds24DateTime(date: Date): string {
  return date.toISOString().slice(0, 19)
}

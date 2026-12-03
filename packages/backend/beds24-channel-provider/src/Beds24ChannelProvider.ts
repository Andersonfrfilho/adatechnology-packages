/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * `ChannelSyncPort` sobre a API V2 da Beds24. Uma instância por propriedade (empresa do host).
 * Sem estado além do token: idempotência, fila e cota ficam com o worker do host.
 */

import type {
  ChannelBooking,
  ChannelInventoryUpdate,
  ChannelPushResult,
  ChannelRoom,
  ChannelSyncPort,
  ChannelWebhookOutcome,
  ChannelWebhookRequest,
} from '@adatechnology/scheduling-contracts'

import { resolveBeds24Config } from './beds24Config'
import type { Beds24ProviderConfig, ResolvedBeds24Config } from './beds24Config'
import {
  BEDS24_ALL_BOOKING_STATUSES,
  BEDS24_MAX_BOOKING_PAGES,
  BEDS24_PATH,
  BEDS24_PROVIDER_NAME,
} from './beds24Constants'
import { createBeds24HttpClient } from './beds24HttpClient'
import type { Beds24HttpClient } from './beds24HttpClient'
import { toBeds24DateTime, toCalendarRanges, toChannelBooking } from './beds24Mappers'
import { bookingsResponseSchema, postResponseSchema, propertiesResponseSchema } from './beds24Schemas'
import { assertWebhookSecret, readWebhookBookingReference } from './beds24Webhook'

async function listRooms(config: ResolvedBeds24Config, http: Beds24HttpClient): Promise<readonly ChannelRoom[]> {
  const response = await http.request(
    {
      method: 'GET',
      path: BEDS24_PATH.PROPERTIES,
      query: { id: String(config.propertyId), includeAllRooms: 'true' },
    },
    propertiesResponseSchema,
  )
  const property = response.data.data.find((item) => item.id === config.propertyId)
  return (property?.roomTypes ?? []).map((room) => ({
    externalRoomId: String(room.id),
    name: room.name ?? `Quarto ${room.id}`,
    unitCount: room.qty ?? 1,
  }))
}

async function pushInventory(
  config: ResolvedBeds24Config,
  http: Beds24HttpClient,
  updates: readonly ChannelInventoryUpdate[],
): Promise<ChannelPushResult> {
  const items = updates
    .filter((update) => update.days.length > 0)
    .map((update) => ({
      externalRoomId: update.externalRoomId,
      body: {
        roomId: Number(update.externalRoomId),
        calendar: toCalendarRanges({ days: update.days, priceSlot: config.priceSlot }),
      },
    }))
  if (items.length === 0) return { acceptedRoomIds: [], rejected: [] }
  const response = await http.request(
    { method: 'POST', path: BEDS24_PATH.CALENDAR, body: items.map((item) => item.body) },
    postResponseSchema,
  )
  // A resposta vem na ordem do pedido, um item por quarto.
  const acceptedRoomIds: string[] = []
  const rejected: { externalRoomId: string; reason: string }[] = []
  items.forEach((item, index) => {
    const outcome = response.data[index]
    if (outcome?.success) {
      acceptedRoomIds.push(item.externalRoomId)
      return
    }
    const reason = outcome?.errors
      ?.map((error) => error.message)
      .filter(Boolean)
      .join('; ')
    rejected.push({ externalRoomId: item.externalRoomId, reason: reason || 'sem resposta para este quarto' })
  })
  return { acceptedRoomIds, rejected, credits: response.credits }
}

async function fetchBookings(
  config: ResolvedBeds24Config,
  http: Beds24HttpClient,
  query: Readonly<Record<string, string | readonly string[]>>,
): Promise<ChannelBooking[]> {
  const bookings: ChannelBooking[] = []
  for (let page = 1; page <= BEDS24_MAX_BOOKING_PAGES; page += 1) {
    const response = await http.request(
      {
        method: 'GET',
        path: BEDS24_PATH.BOOKINGS,
        query: { ...query, propertyId: String(config.propertyId), page: String(page) },
      },
      bookingsResponseSchema,
    )
    bookings.push(...response.data.data.map(toChannelBooking))
    if (!response.data.pages?.nextPageExists) break
  }
  return bookings
}

export function createBeds24ChannelProvider(input: Beds24ProviderConfig): ChannelSyncPort {
  const config = resolveBeds24Config(input)
  const http = createBeds24HttpClient(config)

  async function getBooking(externalBookingId: string): Promise<ChannelBooking | undefined> {
    if (!/^\d+$/.test(externalBookingId)) return undefined
    const bookings = await fetchBookings(config, http, {
      id: externalBookingId,
      status: BEDS24_ALL_BOOKING_STATUSES,
    })
    return bookings.find((booking) => booking.externalBookingId === externalBookingId)
  }

  return {
    providerName: BEDS24_PROVIDER_NAME,
    listRooms: () => listRooms(config, http),
    pushInventory: (params) => pushInventory(config, http, params.updates),
    getBooking: (params) => getBooking(params.externalBookingId),
    listBookingsModifiedSince: (params) =>
      fetchBookings(config, http, {
        modifiedFrom: toBeds24DateTime(params.since),
        status: BEDS24_ALL_BOOKING_STATUSES,
      }),
    async handleBookingWebhook(request: ChannelWebhookRequest): Promise<ChannelWebhookOutcome> {
      assertWebhookSecret({ request, secret: config.webhookSecret })
      const reference = readWebhookBookingReference(request.rawBody)
      if (!reference) return { outcome: 'ignored', reason: 'corpo sem id de reserva' }
      if (reference.propertyId !== undefined && reference.propertyId !== config.propertyId) {
        return { outcome: 'ignored', reason: 'reserva de outra propriedade' }
      }
      const booking = await getBooking(String(reference.bookingId))
      if (!booking) return { outcome: 'ignored', reason: 'reserva não encontrada na Beds24' }
      return { outcome: 'booking', booking }
    },
  }
}

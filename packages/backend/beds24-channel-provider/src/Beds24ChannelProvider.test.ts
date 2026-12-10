/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import {
  ChannelSyncError,
  ChannelSyncRateLimitedError,
  ChannelWebhookRejectedError,
} from '@adatechnology/scheduling-contracts'

import { createBeds24ChannelProvider } from './Beds24ChannelProvider'
import type { Beds24ProviderConfig } from './beds24Config'
import { toCalendarRanges, toChannelBooking } from './beds24Mappers'

const SECRET = 'segredo-do-webhook-com-32-caracteres!!'
const PROPERTY_ID = 777

type Call = { readonly url: URL; readonly init: RequestInit | undefined }
type Reply = { readonly status?: number; readonly body: unknown; readonly headers?: Record<string, string> }

function fakeFetch(replies: Reply[]): { calls: Call[]; fetch: Beds24ProviderConfig['fetch'] } {
  const calls: Call[] = []
  return {
    calls,
    fetch: async (input, init) => {
      calls.push({ url: new URL(input), init })
      const reply = replies.shift()
      if (!reply) throw new Error('chamada inesperada')
      return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: reply.headers })
    },
  }
}

function provider(replies: Reply[], overrides: Partial<Beds24ProviderConfig> = {}) {
  const fake = fakeFetch(replies)
  const port = createBeds24ChannelProvider({
    credentials: { kind: 'organization', organization: 'ada', accessToken: 'tok' },
    propertyId: PROPERTY_ID,
    webhookSecret: SECRET,
    fetch: fake.fetch,
    ...overrides,
  })
  return { port, calls: fake.calls }
}

function header(call: Call | undefined, name: string): string | undefined {
  return new Headers(call?.init?.headers).get(name) ?? undefined
}

const BOOKING = {
  id: 5001,
  propertyId: PROPERTY_ID,
  roomId: 11,
  status: 'confirmed',
  arrival: '2027-01-06',
  departure: '2027-01-10',
  numAdult: 2,
  numChild: 1,
  price: 4500.5,
  channel: 'despegar',
  apiReference: 'DEC-123',
  modifiedTime: '2026-12-03T10:00:00Z',
  firstName: ' Ana ',
  lastName: 'Souza',
  email: 'ana.123@guest.booking.com',
  phone: '+55 11 3333-4444',
  mobile: '+55 11 98888-7777',
  address: 'não deve ser lido',
}

describe('toCalendarRanges', () => {
  it('junta dias seguidos iguais e separa quando muda', () => {
    const ranges = toCalendarRanges({
      priceSlot: 2,
      days: [
        { date: '2027-01-08', available: 1, priceCents: 225000, minStay: 2 },
        { date: '2027-01-06', available: 1, priceCents: 225000, minStay: 2 },
        { date: '2027-01-07', available: 1, priceCents: 225000, minStay: 2 },
        { date: '2027-01-09', available: 0, closed: true },
        { date: '2027-01-10', available: 1, closedToArrival: true, closedToDeparture: true },
      ],
    })
    expect(ranges).toEqual([
      { from: '2027-01-06', to: '2027-01-08', numAvail: 1, override: 'none', price2: 2250, minStay: 2 },
      { from: '2027-01-09', to: '2027-01-09', numAvail: 0, override: 'blackout' },
      { from: '2027-01-10', to: '2027-01-10', numAvail: 1, override: 'noCheckInOrCheckOut' },
    ])
  })

  it('não junta dias com buraco entre eles', () => {
    const ranges = toCalendarRanges({
      priceSlot: 1,
      days: [
        { date: '2027-01-06', available: 1 },
        { date: '2027-01-08', available: 1 },
      ],
    })
    expect(ranges.map((range) => [range.from, range.to])).toEqual([
      ['2027-01-06', '2027-01-06'],
      ['2027-01-08', '2027-01-08'],
    ])
  })

  it('recusa data inválida, dia repetido e preço quebrado', () => {
    expect(() => toCalendarRanges({ priceSlot: 1, days: [{ date: '2027-13-01', available: 1 }] })).toThrow(
      ChannelSyncError,
    )
    expect(() =>
      toCalendarRanges({
        priceSlot: 1,
        days: [
          { date: '2027-01-06', available: 1 },
          { date: '2027-01-06', available: 1 },
        ],
      }),
    ).toThrow('dia repetido')
    expect(() =>
      toCalendarRanges({ priceSlot: 1, days: [{ date: '2027-01-06', available: 1, priceCents: 10.5 }] }),
    ).toThrow('preço inválido')
  })
})

describe('pushInventory', () => {
  it('manda um item por quarto e devolve aceitos, recusados e a cota', async () => {
    const { port, calls } = provider([
      {
        body: [{ success: true }, { success: false, errors: [{ message: 'room not found' }] }],
        headers: { 'X-FiveMinCreditLimit-Remaining': '87', 'X-FiveMinCreditLimit-ResetsIn': '120' },
      },
    ])
    const result = await port.pushInventory({
      updates: [
        { externalRoomId: '11', days: [{ date: '2027-01-06', available: 1 }] },
        { externalRoomId: '12', days: [{ date: '2027-01-06', available: 0 }] },
        { externalRoomId: '13', days: [] },
      ],
    })
    expect(result).toEqual({
      acceptedRoomIds: ['11'],
      rejected: [{ externalRoomId: '12', reason: 'room not found' }],
      credits: { remaining: 87, resetsInSeconds: 120 },
    })
    expect(calls[0]?.url.pathname).toBe('/v2/inventory/rooms/calendar')
    expect(JSON.parse(String(calls[0]?.init?.body))).toHaveLength(2)
    expect(header(calls[0], 'organization')).toBe('ada')
    expect(header(calls[0], 'token')).toBe(`tok:p${PROPERTY_ID}`)
  })

  it('sem dias, não chama a API', async () => {
    const { port, calls } = provider([])
    expect(await port.pushInventory({ updates: [] })).toEqual({ acceptedRoomIds: [], rejected: [] })
    expect(calls).toHaveLength(0)
  })

  it('cota esgotada vira erro temporário com o tempo de espera', async () => {
    const { port } = provider([
      {
        status: 429,
        body: { success: false, error: 'Usage limit exceeded' },
        headers: { 'x-fivemincreditlimit-remaining': '0', 'x-fivemincreditlimit-resetsin': '95' },
      },
    ])
    const failure = await port
      .pushInventory({ updates: [{ externalRoomId: '11', days: [{ date: '2027-01-06', available: 1 }] }] })
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(ChannelSyncRateLimitedError)
    expect((failure as ChannelSyncRateLimitedError).retryAfterSeconds).toBe(95)
    expect((failure as ChannelSyncRateLimitedError).isTemporary).toBe(true)
  })

  it('credencial recusada é permanente e não vaza o token', async () => {
    const { port } = provider([{ status: 403, body: { success: false, error: 'Token not valid' } }])
    const failure = (await port.listRooms().catch((error: unknown) => error)) as ChannelSyncError
    expect(failure.code).toBe('CHANNEL_SYNC_UNAUTHORIZED')
    expect(failure.isTemporary).toBe(false)
    expect(failure.message).not.toContain('tok:')
  })

  it('5xx é temporário', async () => {
    const { port } = provider([{ status: 502, body: {} }])
    const failure = (await port.listRooms().catch((error: unknown) => error)) as ChannelSyncError
    expect(failure.code).toBe('CHANNEL_SYNC_TEMPORARY')
    expect(failure.isTemporary).toBe(true)
  })
})

describe('refresh token', () => {
  it('troca por token de 24 h uma vez e reaproveita', async () => {
    const { port, calls } = provider(
      [
        { body: { token: 'curto', expiresIn: 86_400 } },
        { body: { data: [{ id: PROPERTY_ID, roomTypes: [{ id: 11, name: 'Chalé 1', qty: 1 }] }] } },
        { body: { data: [{ id: PROPERTY_ID, roomTypes: [] }] } },
      ],
      { credentials: { kind: 'refreshToken', refreshToken: 'refresh' } },
    )
    expect(await port.listRooms()).toEqual([{ externalRoomId: '11', name: 'Chalé 1', unitCount: 1 }])
    await port.listRooms()
    expect(calls.map((call) => call.url.pathname)).toEqual([
      '/v2/authentication/token',
      '/v2/properties',
      '/v2/properties',
    ])
    expect(header(calls[0], 'refreshToken')).toBe('refresh')
    expect(header(calls[1], 'token')).toBe('curto')
    expect(header(calls[1], 'organization')).toBeUndefined()
  })
})

describe('reservas', () => {
  it('reconciliação pede todos os estados e segue as páginas', async () => {
    const { port, calls } = provider([
      { body: { data: [BOOKING], pages: { nextPageExists: true } } },
      {
        body: {
          data: [
            {
              ...BOOKING,
              id: 5002,
              status: 'black',
              channel: null,
              price: null,
              firstName: null,
              lastName: '  ',
              email: '',
              phone: null,
              mobile: null,
            },
          ],
          pages: { nextPageExists: false },
        },
      },
    ])
    const bookings = await port.listBookingsModifiedSince({ since: new Date('2026-12-03T09:30:15.123Z') })
    expect(calls[0]?.url.searchParams.get('modifiedFrom')).toBe('2026-12-03T09:30:15')
    expect(calls[0]?.url.searchParams.getAll('status')).toContain('cancelled')
    expect(calls[1]?.url.searchParams.get('page')).toBe('2')
    expect(bookings[0]).toEqual({
      externalBookingId: '5001',
      externalRoomId: '11',
      externalUnitId: undefined,
      channel: 'despegar',
      channelRaw: undefined,
      channelReference: 'DEC-123',
      status: 'confirmed',
      checkIn: '2027-01-06',
      checkOut: '2027-01-10',
      adults: 2,
      children: 1,
      totalCents: 450050,
      bookedAt: undefined,
      modifiedAt: new Date('2026-12-03T10:00:00Z'),
      guest: { name: 'Ana Souza', email: 'ana.123@guest.booking.com', phone: '+55 11 98888-7777' },
    })
    expect(bookings[1]?.status).toBe('blocked')
    expect(bookings[1]?.totalCents).toBeUndefined()
    expect(bookings[1]?.guest).toBeUndefined()
    expect(JSON.stringify(bookings)).not.toContain('não deve ser lido')
  })
})

describe('hóspede', () => {
  it('usa o telefone fixo quando não há celular e o sobrenome sozinho quando falta o nome', () => {
    const booking = toChannelBooking({ ...BOOKING, firstName: null, mobile: ' ', email: null })
    expect(booking.guest).toEqual({ name: 'Souza', email: undefined, phone: '+55 11 3333-4444' })
  })
})

describe('webhook', () => {
  const body = JSON.stringify({ timeStamp: '2026-12-03T10:00:00Z', booking: { id: 5001, propertyId: PROPERTY_ID } })

  it('sem segredo configurado, recusa tudo', async () => {
    const { port } = provider([], { webhookSecret: '' })
    await expect(
      port.handleBookingWebhook({ headers: { 'x-beds24-webhook-secret': '' }, rawBody: body }),
    ).rejects.toBeInstanceOf(ChannelWebhookRejectedError)
  })

  it('segredo errado é recusado sem chamar a API', async () => {
    const { port, calls } = provider([])
    await expect(
      port.handleBookingWebhook({ headers: { 'X-Beds24-Webhook-Secret': 'outro' }, rawBody: body }),
    ).rejects.toThrow('segredo')
    expect(calls).toHaveLength(0)
  })

  it('segredo certo (cabeçalho ou query) relê a reserva na API', async () => {
    const { port, calls } = provider([
      { body: { data: [BOOKING], pages: { nextPageExists: false } } },
      { body: { data: [BOOKING], pages: { nextPageExists: false } } },
    ])
    const byHeader = await port.handleBookingWebhook({ headers: { 'X-Beds24-Webhook-Secret': SECRET }, rawBody: body })
    const byQuery = await port.handleBookingWebhook({ headers: {}, query: { secret: SECRET }, rawBody: body })
    expect(byHeader.outcome).toBe('booking')
    expect(byQuery.outcome).toBe('booking')
    expect(calls[0]?.url.searchParams.get('id')).toBe('5001')
  })

  it('ignora corpo sem id e reserva de outra propriedade', async () => {
    const { port, calls } = provider([])
    const headers = { 'x-beds24-webhook-secret': SECRET }
    expect(await port.handleBookingWebhook({ headers, rawBody: 'não é json' })).toEqual({
      outcome: 'ignored',
      reason: 'corpo sem id de reserva',
    })
    expect(
      await port.handleBookingWebhook({ headers, rawBody: JSON.stringify({ booking: { id: 1, propertyId: 9 } }) }),
    ).toEqual({ outcome: 'ignored', reason: 'reserva de outra propriedade' })
    expect(calls).toHaveLength(0)
  })
})

describe('configuração', () => {
  it('recusa segredo curto sem repetir o valor', () => {
    expect(() =>
      createBeds24ChannelProvider({
        credentials: { kind: 'organization', organization: 'ada', accessToken: 'tok' },
        propertyId: PROPERTY_ID,
        webhookSecret: 'curto-demais',
      }),
    ).toThrow(/webhookSecret precisa/)
  })
})

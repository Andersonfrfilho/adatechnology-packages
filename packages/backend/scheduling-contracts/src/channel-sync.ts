/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Porta de channel manager (Beds24 hoje, Channex depois): o host é a agenda-mestra, empurra
 * disponibilidade, preço e restrições por dia e recebe as reservas dos portais. Uma instância do
 * provider atende uma conta/propriedade; o host cria uma por empresa.
 */

import { SchedulingError } from './errors'

/** Data civil `YYYY-MM-DD`, sem fuso: é o dia da diária, como os portais entendem. */
export type CivilDate = string

export const CHANNEL_BOOKING_STATUS = {
  CONFIRMED: 'confirmed',
  /** Pedido ainda não aceito pelo anfitrião (solicitação de reserva, consulta). */
  PENDING: 'pending',
  CANCELLED: 'cancelled',
  /** Bloqueio feito no próprio channel manager, sem hóspede. */
  BLOCKED: 'blocked',
} as const
export type ChannelBookingStatus = (typeof CHANNEL_BOOKING_STATUS)[keyof typeof CHANNEL_BOOKING_STATUS]

/** Portal de origem normalizado. Portal sem nome aqui chega como `other` com `channelRaw`. */
export const BOOKING_CHANNEL = {
  BOOKING_COM: 'booking_com',
  AIRBNB: 'airbnb',
  EXPEDIA: 'expedia',
  /** Despegar e Decolar são o mesmo portal (Decolar é a marca no Brasil). */
  DESPEGAR: 'despegar',
  VRBO: 'vrbo',
  DIRECT: 'direct',
  OTHER: 'other',
} as const
export type BookingChannel = (typeof BOOKING_CHANNEL)[keyof typeof BOOKING_CHANNEL]

export type ChannelRoom = {
  readonly externalRoomId: string
  readonly name: string
  /** Quantas unidades iguais o quarto vende (chalé avulso = 1). */
  readonly unitCount: number
}

export type ChannelDayInventory = {
  readonly date: CivilDate
  /** Unidades livres no dia (0 = esgotado). */
  readonly available: number
  /** Fechado para venda, independente de `available`. */
  readonly closed?: boolean | undefined
  /** Preço da diária em centavos, na moeda da conta no channel manager. Ausente: não mexe no preço. */
  readonly priceCents?: number | undefined
  /** Estadia mínima, em noites, para quem chega neste dia. */
  readonly minStay?: number | undefined
  readonly maxStay?: number | undefined
  /** Não aceita entrada neste dia (ex.: só entra quarta, quinta ou sexta). */
  readonly closedToArrival?: boolean | undefined
  /** Não aceita saída neste dia. */
  readonly closedToDeparture?: boolean | undefined
}

export type ChannelInventoryUpdate = {
  readonly externalRoomId: string
  readonly days: readonly ChannelDayInventory[]
}

export type ChannelCreditStatus = {
  readonly remaining: number
  readonly resetsInSeconds: number
}

export type ChannelPushResult = {
  readonly acceptedRoomIds: readonly string[]
  readonly rejected: readonly { readonly externalRoomId: string; readonly reason: string }[]
  /** Cota de chamadas que sobrou, quando o fornecedor informa: o worker usa para espaçar envios. */
  readonly credits?: ChannelCreditStatus | undefined
}

/**
 * Reserva vinda do portal, sem dado pessoal do hóspede: nome, contato e documento ficam no
 * channel manager e o host busca só se precisar (com consentimento e escopo próprios).
 */
/**
 * Contato do hóspede que o portal repassou. Cada campo só vem quando o fornecedor informa (e a conta tem
 * permissão de ler dados pessoais); o texto vem como o portal mandou, sem normalizar. Dado pessoal (LGPD):
 * não logar.
 */
export type ChannelBookingGuest = {
  readonly name?: string | undefined
  /** Pode ser um e-mail de repasse do portal (ex.: `@guest.booking.com`), que entrega ao hóspede. */
  readonly email?: string | undefined
  readonly phone?: string | undefined
}

export type ChannelBooking = {
  readonly externalBookingId: string
  readonly externalRoomId: string
  readonly externalUnitId?: string | undefined
  readonly channel: BookingChannel
  /** Código cru do fornecedor para o portal, útil quando `channel` é `other`. */
  readonly channelRaw?: string | undefined
  /** Código da reserva no portal (o que o hóspede vê), quando informado. */
  readonly channelReference?: string | undefined
  readonly status: ChannelBookingStatus
  readonly checkIn: CivilDate
  readonly checkOut: CivilDate
  readonly adults: number
  readonly children: number
  /** Valor total em centavos na moeda da conta, quando o portal informa. */
  readonly totalCents?: number | undefined
  readonly bookedAt?: Date | undefined
  readonly modifiedAt?: Date | undefined
  /** Ausente quando o fornecedor não manda nenhum dado do hóspede. */
  readonly guest?: ChannelBookingGuest | undefined
}

export type ChannelWebhookRequest = {
  readonly headers: Readonly<Record<string, string | undefined>>
  readonly query?: Readonly<Record<string, string | undefined>> | undefined
  readonly rawBody: string
}

/** O webhook é só um aviso: o provider confere o segredo e busca a reserva na API antes de devolver. */
export type ChannelWebhookOutcome =
  | { readonly outcome: 'booking'; readonly booking: ChannelBooking }
  | { readonly outcome: 'ignored'; readonly reason: string }

export interface ChannelSyncPort {
  /** Nome do fornecedor (`beds24`), para log e para a coluna de origem da reserva. */
  readonly providerName: string
  listRooms(): Promise<readonly ChannelRoom[]>
  pushInventory(params: { readonly updates: readonly ChannelInventoryUpdate[] }): Promise<ChannelPushResult>
  getBooking(params: { readonly externalBookingId: string }): Promise<ChannelBooking | undefined>
  /** Reconciliação: tudo o que mudou desde `since` (novas, alteradas e canceladas). */
  listBookingsModifiedSince(params: { readonly since: Date }): Promise<readonly ChannelBooking[]>
  handleBookingWebhook(request: ChannelWebhookRequest): Promise<ChannelWebhookOutcome>
}

export const CHANNEL_SYNC_ERROR_CODES = {
  CONFIG_INVALID: 'CHANNEL_SYNC_CONFIG_INVALID',
  UNAUTHORIZED: 'CHANNEL_SYNC_UNAUTHORIZED',
  RATE_LIMITED: 'CHANNEL_SYNC_RATE_LIMITED',
  TEMPORARY: 'CHANNEL_SYNC_TEMPORARY',
  REJECTED: 'CHANNEL_SYNC_REJECTED',
  WEBHOOK_REJECTED: 'CHANNEL_SYNC_WEBHOOK_REJECTED',
} as const
export type ChannelSyncErrorCode = (typeof CHANNEL_SYNC_ERROR_CODES)[keyof typeof CHANNEL_SYNC_ERROR_CODES]

export type ChannelSyncErrorParams = {
  readonly message: string
  readonly code: ChannelSyncErrorCode
  readonly isTemporary: boolean
  readonly details?: Record<string, unknown> | undefined
}

/**
 * `isTemporary`: o mesmo pedido pode dar certo depois (rede, 5xx, cota esgotada); o worker
 * reenfileira com espera. Permanente: credencial, mapeamento ou dado errado; vai para a equipe.
 */
export class ChannelSyncError extends SchedulingError {
  readonly isTemporary: boolean

  constructor(params: ChannelSyncErrorParams) {
    super(params.message, params.isTemporary ? 503 : 502, params.code, params.details)
    this.name = 'ChannelSyncError'
    this.isTemporary = params.isTemporary
  }
}

export class ChannelSyncRateLimitedError extends ChannelSyncError {
  constructor(readonly retryAfterSeconds: number) {
    super({
      message: 'Cota de chamadas do channel manager esgotada.',
      code: CHANNEL_SYNC_ERROR_CODES.RATE_LIMITED,
      isTemporary: true,
      details: { retryAfterSeconds },
    })
    this.name = 'ChannelSyncRateLimitedError'
  }
}

export class ChannelWebhookRejectedError extends ChannelSyncError {
  constructor(reason: string) {
    super({
      message: `Webhook do channel manager recusado: ${reason}.`,
      code: CHANNEL_SYNC_ERROR_CODES.WEBHOOK_REJECTED,
      isTemporary: false,
    })
    this.name = 'ChannelWebhookRejectedError'
  }
}

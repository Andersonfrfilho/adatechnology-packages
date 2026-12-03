/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * A Beds24 não assina o webhook de reserva. Por isso: (1) segredo próprio na URL ou num cabeçalho,
 * comparado em tempo constante; (2) o corpo só serve para achar o id, e a reserva é lida de novo na
 * API com a credencial da conta. Um corpo forjado com segredo vazado não injeta dado: no máximo faz
 * reler uma reserva que já existe. Repetição é idempotente pelo mesmo motivo.
 */

import { createHash, timingSafeEqual } from 'node:crypto'

import { ChannelWebhookRejectedError } from '@adatechnology/scheduling-contracts'
import type { ChannelWebhookRequest } from '@adatechnology/scheduling-contracts'

import { BEDS24_WEBHOOK_SECRET_HEADER, BEDS24_WEBHOOK_SECRET_QUERY } from './beds24Constants'
import { bookingWebhookSchema } from './beds24Schemas'

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest()
}

function findHeader(headers: ChannelWebhookRequest['headers'], name: string): string | undefined {
  const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  return entry?.[1]
}

export function assertWebhookSecret(params: {
  readonly request: ChannelWebhookRequest
  readonly secret: string
}): void {
  // Fail-closed: sem segredo configurado, nenhum webhook é aceito.
  if (params.secret.length === 0) throw new ChannelWebhookRejectedError('segredo do webhook não configurado')
  const received =
    findHeader(params.request.headers, BEDS24_WEBHOOK_SECRET_HEADER) ??
    params.request.query?.[BEDS24_WEBHOOK_SECRET_QUERY]
  if (!received || !timingSafeEqual(digest(received), digest(params.secret))) {
    throw new ChannelWebhookRejectedError('segredo ausente ou diferente')
  }
}

export type WebhookBookingReference = { readonly bookingId: number; readonly propertyId: number | undefined }

export function readWebhookBookingReference(rawBody: string): WebhookBookingReference | undefined {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody)
  } catch {
    return undefined
  }
  const result = bookingWebhookSchema.safeParse(parsed)
  if (!result.success) return undefined
  return { bookingId: result.data.booking.id, propertyId: result.data.booking.propertyId ?? undefined }
}

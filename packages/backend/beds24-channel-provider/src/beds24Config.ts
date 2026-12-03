/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { CHANNEL_SYNC_ERROR_CODES, ChannelSyncError } from '@adatechnology/scheduling-contracts'
import type { ClockPort } from '@adatechnology/scheduling-contracts'
import { z } from 'zod'

import { BEDS24_API_URL, BEDS24_WEBHOOK_SECRET_MIN_LENGTH } from './beds24Constants'

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

/**
 * Duas formas de entrar na conta do cliente:
 * - `organization`: parceiro do Marketplace da Beds24. Um token da Ada vale para toda conta que ativou a
 *   integração com um clique; o provider acrescenta `:p<propertyId>` ao token.
 * - `refreshToken`: convite gerado pelo próprio cliente (Settings > Marketplace > API). Serve para a conta
 *   de teste e para quem ainda não ativou pelo Marketplace.
 */
export type Beds24Credentials =
  | { readonly kind: 'organization'; readonly organization: string; readonly accessToken: string }
  | { readonly kind: 'refreshToken'; readonly refreshToken: string }

/** Onde guardar o token de 24 h entre instâncias (opcional; sem ele, guarda na memória do processo). */
export interface Beds24TokenCachePort {
  get(key: string): Promise<{ readonly token: string; readonly expiresAt: Date } | undefined>
  set(key: string, value: { readonly token: string; readonly expiresAt: Date }): Promise<void>
}

export type Beds24ProviderConfig = {
  readonly credentials: Beds24Credentials
  readonly propertyId: number
  /** Qual dos 16 preços diários da Beds24 recebe a diária (Settings > Prices > Daily Price Rules). */
  readonly priceSlot?: number | undefined
  /** Segredo que a Beds24 manda no webhook (cabeçalho ou `?secret=` na URL). Vazio: webhook recusado. */
  readonly webhookSecret: string
  readonly apiUrl?: string | undefined
  readonly tokenCache?: Beds24TokenCachePort | undefined
  /** Para teste: troca o `fetch` global e o relógio. */
  readonly fetch?: FetchLike | undefined
  readonly clock?: ClockPort | undefined
}

export type ResolvedBeds24Config = {
  readonly credentials: Beds24Credentials
  readonly propertyId: number
  readonly priceSlot: number
  readonly webhookSecret: string
  readonly apiUrl: string
  readonly tokenCache: Beds24TokenCachePort | undefined
  readonly fetch: FetchLike
  readonly clock: ClockPort
}

const credentialsSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('organization'),
    organization: z.string().trim().min(1, 'organization vazia'),
    accessToken: z.string().trim().min(1, 'accessToken vazio'),
  }),
  z.object({ kind: z.literal('refreshToken'), refreshToken: z.string().trim().min(1, 'refreshToken vazio') }),
])

const configSchema = z.object({
  credentials: credentialsSchema,
  propertyId: z.number().int().positive(),
  priceSlot: z.number().int().min(1).max(16).optional(),
  webhookSecret: z
    .string()
    .trim()
    .refine((secret) => secret.length === 0 || secret.length >= BEDS24_WEBHOOK_SECRET_MIN_LENGTH, {
      message: `webhookSecret precisa ter ao menos ${BEDS24_WEBHOOK_SECRET_MIN_LENGTH} caracteres (ou ficar vazio para desligar)`,
    }),
  apiUrl: z.string().url().optional(),
  tokenCache: z
    .custom<Beds24TokenCachePort>((value) => typeof (value as Beds24TokenCachePort)?.get === 'function')
    .optional(),
  fetch: z.custom<FetchLike>((value) => typeof value === 'function').optional(),
  clock: z.custom<ClockPort>((value) => typeof (value as ClockPort | undefined)?.now === 'function').optional(),
})

export function resolveBeds24Config(config: Beds24ProviderConfig): ResolvedBeds24Config {
  const parsed = configSchema.safeParse(config)
  if (!parsed.success) {
    // A mensagem cita só o campo e a regra, nunca o valor (token).
    throw new ChannelSyncError({
      message: parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '),
      code: CHANNEL_SYNC_ERROR_CODES.CONFIG_INVALID,
      isTemporary: false,
    })
  }
  const value = parsed.data
  return {
    credentials: value.credentials,
    propertyId: value.propertyId,
    priceSlot: value.priceSlot ?? 1,
    webhookSecret: value.webhookSecret,
    apiUrl: (value.apiUrl ?? BEDS24_API_URL).replace(/\/+$/, ''),
    tokenCache: value.tokenCache,
    fetch: value.fetch ?? ((input, init) => fetch(input, init)),
    clock: value.clock ?? { now: () => new Date() },
  }
}

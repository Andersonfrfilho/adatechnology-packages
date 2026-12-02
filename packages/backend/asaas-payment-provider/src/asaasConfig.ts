/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { PaymentConfigInvalidError } from '@adatechnology/payment-contracts'
import type { ClockPort } from '@adatechnology/payment-contracts'
import { z } from 'zod'

import {
  ASAAS_API_KEY_PREFIX,
  ASAAS_API_URL,
  ASAAS_DEFAULT_USER_AGENT,
  ASAAS_ENVIRONMENT,
  ASAAS_WEBHOOK_TOKEN_MIN_LENGTH,
} from './asaasConstants'

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export type AsaasProviderConfig = {
  /** Chave de API da conta que recebe (`$aact_prod_...` ou `$aact_hmlg_...`). */
  readonly apiKey: string
  readonly environment: 'sandbox' | 'production'
  /** Token do webhook (campo "Token de autenticação" na tela do webhook). Vazio: o webhook é recusado. */
  readonly webhookToken: string
  readonly userAgent?: string | undefined
  /** Para teste: troca o `fetch` global. */
  readonly fetch?: FetchLike | undefined
  /** Para teste: troca o relógio. */
  readonly clock?: ClockPort | undefined
}

export type ResolvedAsaasConfig = {
  readonly apiKey: string
  readonly apiUrl: string
  readonly webhookToken: string
  readonly userAgent: string
  readonly fetch: FetchLike
  readonly clock: ClockPort
}

const configSchema = z
  .object({
    apiKey: z.string().trim().min(1, 'apiKey vazia'),
    environment: z.enum([ASAAS_ENVIRONMENT.SANDBOX, ASAAS_ENVIRONMENT.PRODUCTION]),
    webhookToken: z
      .string()
      .trim()
      .refine((token) => token.length === 0 || token.length >= ASAAS_WEBHOOK_TOKEN_MIN_LENGTH, {
        message: `webhookToken precisa ter ao menos ${ASAAS_WEBHOOK_TOKEN_MIN_LENGTH} caracteres (ou ficar vazio para desligar)`,
      }),
    userAgent: z.string().trim().min(1).optional(),
    fetch: z.custom<FetchLike>((value) => typeof value === 'function').optional(),
    clock: z.custom<ClockPort>((value) => typeof (value as ClockPort | undefined)?.now === 'function').optional(),
  })
  .superRefine((config, context) => {
    // A mensagem nunca repete a chave: só diz qual ambiente ela deveria ser.
    if (!config.apiKey.startsWith(ASAAS_API_KEY_PREFIX[config.environment])) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['apiKey'],
        message: `a chave não é do ambiente ${config.environment} (esperado o prefixo ${ASAAS_API_KEY_PREFIX[config.environment]})`,
      })
    }
  })

export function resolveAsaasConfig(config: AsaasProviderConfig): ResolvedAsaasConfig {
  const parsed = configSchema.safeParse(config)
  if (!parsed.success) {
    throw new PaymentConfigInvalidError(
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '),
    )
  }
  const value = parsed.data
  return {
    apiKey: value.apiKey,
    apiUrl: ASAAS_API_URL[value.environment],
    webhookToken: value.webhookToken,
    userAgent: value.userAgent ?? ASAAS_DEFAULT_USER_AGENT,
    fetch: value.fetch ?? ((input, init) => fetch(input, init)),
    clock: value.clock ?? { now: () => new Date() },
  }
}

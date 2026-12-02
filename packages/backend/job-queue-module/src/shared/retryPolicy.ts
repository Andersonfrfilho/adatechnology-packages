/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { isPermanentJobError } from '@adatechnology/job-queue-contracts'

export type BackoffOptions = {
  /** Espera após a 1ª falha; dobra a cada tentativa. Padrão 5 s. */
  readonly baseSeconds?: number
  /** Teto da espera (vale depois do jitter). Padrão 1 h. */
  readonly maxSeconds?: number
  /** Fração de variação aleatória (0.2 = ±20%). Padrão 0.2. */
  readonly jitterRatio?: number
  /** Fonte de aleatoriedade em [0, 1); injetável para teste. */
  readonly random?: () => number
}

export const DEFAULT_MAX_ATTEMPTS = 5
const DEFAULT_BASE_SECONDS = 5
const DEFAULT_MAX_SECONDS = 3_600
const DEFAULT_JITTER_RATIO = 0.2
const MAX_ERROR_LENGTH = 500

export function computeBackoffSeconds(params: {
  readonly attempts: number
  readonly backoff?: BackoffOptions
}): number {
  const base = params.backoff?.baseSeconds ?? DEFAULT_BASE_SECONDS
  const max = params.backoff?.maxSeconds ?? DEFAULT_MAX_SECONDS
  const jitterRatio = params.backoff?.jitterRatio ?? DEFAULT_JITTER_RATIO
  const random = params.backoff?.random ?? Math.random
  const exponential = base * 2 ** Math.max(0, params.attempts - 1)
  const jitter = 1 + (random() * 2 - 1) * jitterRatio
  return Math.min(max, Math.max(0, exponential * jitter))
}

export function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error))
}

/** `Nome: mensagem`, truncado. A mensagem do handler não pode conter dado pessoal (ver README). */
export function describeError(error: Error): string {
  return `${error.name}: ${error.message}`.slice(0, MAX_ERROR_LENGTH)
}

export type FailureDecision =
  { readonly outcome: 'retry'; readonly nextRunAt: Date } | { readonly outcome: 'exhausted' }

/** Permanente ou sem tentativas sobrando → `failed`; senão backoff exponencial com jitter. */
export function decideAfterFailure(params: {
  readonly error: Error
  readonly attempts: number
  readonly maxAttempts: number
  readonly now: Date
  readonly backoff?: BackoffOptions
}): FailureDecision {
  if (isPermanentJobError(params.error) || params.attempts >= params.maxAttempts) return { outcome: 'exhausted' }
  const delaySeconds = computeBackoffSeconds({ attempts: params.attempts, backoff: params.backoff })
  return { outcome: 'retry', nextRunAt: new Date(params.now.getTime() + delaySeconds * 1_000) }
}

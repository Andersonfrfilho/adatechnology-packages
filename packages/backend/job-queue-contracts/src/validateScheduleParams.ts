/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { InvalidJobParamsError } from './errors'
import type { ScheduleJobParams } from './jobQueue.types'

function assertNonEmpty(value: unknown, field: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new InvalidJobParamsError(`${field} deve ser um texto não vazio`)
  }
}

/** Fronteira do `schedule`: toda implementação da porta chama isto antes de gravar. */
export function validateScheduleParams(params: ScheduleJobParams): void {
  assertNonEmpty(params.kind, 'kind')
  assertNonEmpty(params.idempotencyKey, 'idempotencyKey')
  assertNonEmpty(params.reference?.type, 'reference.type')
  assertNonEmpty(params.reference?.id, 'reference.id')
  if (params.ownerRef !== undefined) assertNonEmpty(params.ownerRef, 'ownerRef')

  if (!(params.runAt instanceof Date) || Number.isNaN(params.runAt.getTime())) {
    throw new InvalidJobParamsError('runAt deve ser uma Date válida')
  }
  if (params.maxAttempts !== undefined && (!Number.isInteger(params.maxAttempts) || params.maxAttempts < 1)) {
    throw new InvalidJobParamsError('maxAttempts deve ser um inteiro >= 1')
  }
  for (const [key, value] of Object.entries(params.payload ?? {})) {
    const isPrimitive =
      typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))
    if (!isPrimitive) throw new InvalidJobParamsError(`payload.${key} deve ser string, número finito ou boolean`)
  }
}

export const MAX_PAGE_LIMIT = 500

export function validatePageLimit(limit: number): void {
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_LIMIT) {
    throw new InvalidJobParamsError(`limit deve ser um inteiro entre 1 e ${MAX_PAGE_LIMIT}`)
  }
}

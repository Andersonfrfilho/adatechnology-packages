/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import {
  InvalidJobParamsError,
  JobStatus,
  PermanentJobError,
  isPermanentJobError,
  validatePageLimit,
  validateScheduleParams,
  type ScheduleJobParams,
} from './index'

const valid: ScheduleJobParams = {
  kind: 'reservation.hold-expiry',
  runAt: new Date('2026-12-02T12:00:00Z'),
  reference: { type: 'reservation', id: 'r-1' },
  idempotencyKey: 'reservation:r-1:hold-expiry',
}

describe('validateScheduleParams', () => {
  it('aceita parâmetros válidos, com e sem opcionais', () => {
    expect(() => validateScheduleParams(valid)).not.toThrow()
    expect(() =>
      validateScheduleParams({ ...valid, ownerRef: 'tenant-1', maxAttempts: 3, payload: { a: 'x', b: 1, c: true } }),
    ).not.toThrow()
  })

  it.each([
    ['kind vazio', { kind: ' ' }],
    ['idempotencyKey vazia', { idempotencyKey: '' }],
    ['reference.id vazio', { reference: { type: 'reservation', id: '' } }],
    ['runAt inválida', { runAt: new Date('x') }],
    ['maxAttempts zero', { maxAttempts: 0 }],
    ['maxAttempts fracionário', { maxAttempts: 1.5 }],
    ['ownerRef vazio', { ownerRef: '' }],
    ['payload aninhado', { payload: { nested: { a: 1 } as never } }],
    ['payload com NaN', { payload: { n: Number.NaN } }],
  ] as const)('rejeita %s', (_label, override) => {
    expect(() => validateScheduleParams({ ...valid, ...override } as ScheduleJobParams)).toThrow(InvalidJobParamsError)
  })
})

describe('validatePageLimit', () => {
  it('aceita 1..500 e recusa o resto', () => {
    expect(() => validatePageLimit(1)).not.toThrow()
    expect(() => validatePageLimit(500)).not.toThrow()
    for (const bad of [0, 501, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => validatePageLimit(bad)).toThrow(InvalidJobParamsError)
    }
  })
})

describe('erros', () => {
  it('PermanentJobError é reconhecido pelo guard, inclusive sem instanceof', () => {
    expect(isPermanentJobError(new PermanentJobError('x'))).toBe(true)
    expect(isPermanentJobError({ isPermanentJobError: true })).toBe(true)
    expect(isPermanentJobError(new Error('x'))).toBe(false)
    expect(isPermanentJobError(undefined)).toBe(false)
  })

  it('JobStatus expõe os cinco estados', () => {
    expect(Object.values(JobStatus).sort()).toEqual(['cancelled', 'done', 'failed', 'pending', 'running'])
  })
})

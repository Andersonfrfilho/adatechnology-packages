/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import { PermanentJobError } from '@adatechnology/job-queue-contracts'

import { computeBackoffSeconds, decideAfterFailure, describeError } from './retryPolicy'

const noJitter = { baseSeconds: 10, maxSeconds: 100, jitterRatio: 0 }

describe('computeBackoffSeconds', () => {
  it('dobra a cada tentativa e respeita o teto', () => {
    expect([1, 2, 3, 4, 5, 6].map((attempts) => computeBackoffSeconds({ attempts, backoff: noJitter }))).toEqual([
      10, 20, 40, 80, 100, 100,
    ])
  })

  it('o teto vale depois do jitter', () => {
    expect(
      computeBackoffSeconds({ attempts: 10, backoff: { ...noJitter, jitterRatio: 0.5, random: () => 0.999999 } }),
    ).toBe(100)
  })

  it('aplica jitter dentro da faixa', () => {
    const low = computeBackoffSeconds({ attempts: 1, backoff: { ...noJitter, jitterRatio: 0.5, random: () => 0 } })
    const high = computeBackoffSeconds({
      attempts: 1,
      backoff: { ...noJitter, jitterRatio: 0.5, random: () => 0.999999 },
    })
    expect(low).toBe(5)
    expect(high).toBeCloseTo(15, 3)
  })
})

describe('decideAfterFailure', () => {
  const now = new Date('2026-12-02T10:00:00Z')

  it('repete com backoff enquanto houver tentativas', () => {
    const decision = decideAfterFailure({ error: new Error('x'), attempts: 1, maxAttempts: 3, now, backoff: noJitter })
    expect(decision).toEqual({ outcome: 'retry', nextRunAt: new Date('2026-12-02T10:00:10Z') })
  })

  it('esgota na última tentativa', () => {
    expect(decideAfterFailure({ error: new Error('x'), attempts: 3, maxAttempts: 3, now }).outcome).toBe('exhausted')
  })

  it('erro permanente esgota de imediato', () => {
    expect(decideAfterFailure({ error: new PermanentJobError('x'), attempts: 1, maxAttempts: 9, now }).outcome).toBe(
      'exhausted',
    )
  })
})

describe('describeError', () => {
  it('trunca mensagens longas', () => {
    expect(describeError(new Error('x'.repeat(2_000))).length).toBe(500)
  })
})

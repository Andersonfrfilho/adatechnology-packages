/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import { createKeyedLimiter } from './keyedLimiter'

describe('createKeyedLimiter', () => {
  it('falha com prazo quando não há vaga, em vez de travar, e volta a funcionar depois', async () => {
    const run = createKeyedLimiter({ maxConcurrent: 1, acquireTimeoutMs: 50 })
    let release: () => void = () => undefined
    const holder = run('a', () => new Promise<void>((resolve) => (release = resolve)))
    await expect(run('b', async () => 'nunca')).rejects.toMatchObject({ code: 'PAYMENT_LOCK_TIMEOUT' })
    release()
    await holder
    expect(await run('c', async () => 'ok')).toBe('ok')
  })

  it('mesma chave entra em fila sem gastar vaga', async () => {
    const run = createKeyedLimiter({ maxConcurrent: 1, acquireTimeoutMs: 1000 })
    const order: number[] = []
    await Promise.all([1, 2, 3].map((n) => run('k', async () => void order.push(n))))
    expect(order).toEqual([1, 2, 3])
  })
})

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Espera dentro do processo, sem segurar conexão do banco: quem aguarda o advisory lock ocupa uma
 * conexão, e o dono do lock precisa de outra para trabalhar. Sem este freio, N esperando a mesma chave
 * esgotam o pool e o dono nunca consegue a sua conexão. A espera por vaga tem prazo: melhor falhar alto
 * do que travar em silêncio.
 */

export type KeyedLimiterOptions = {
  readonly maxConcurrent: number
  readonly acquireTimeoutMs: number
}

type Waiter = { readonly resume: () => void; readonly timer: ReturnType<typeof setTimeout> }

export function createKeyedLimiter(options: KeyedLimiterOptions) {
  const tails = new Map<string, Promise<unknown>>()
  const waiting: Waiter[] = []
  let running = 0

  async function acquire(key: string): Promise<void> {
    if (running < options.maxConcurrent) {
      running += 1
      return
    }
    await new Promise<void>((resolve, reject) => {
      const waiter: Waiter = {
        resume: () => {
          clearTimeout(waiter.timer)
          resolve()
        },
        timer: setTimeout(() => {
          waiting.splice(waiting.indexOf(waiter), 1)
          reject(new Error(`payment-module: sem vaga para a tranca "${key}" em ${options.acquireTimeoutMs} ms`))
        }, options.acquireTimeoutMs),
      }
      waiting.push(waiter)
    })
  }

  function release(): void {
    const next = waiting.shift()
    if (next) next.resume()
    else running -= 1
  }

  return async function run<T>(key: string, work: () => Promise<T>): Promise<T> {
    const previous = tails.get(key) ?? Promise.resolve()
    const turn = previous.then(async () => {
      await acquire(key)
      try {
        return await work()
      } finally {
        release()
      }
    })
    const tail = turn.catch(() => undefined)
    tails.set(key, tail)
    try {
      return await turn
    } finally {
      if (tails.get(key) === tail) tails.delete(key)
    }
  }
}

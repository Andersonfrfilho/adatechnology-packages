/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Espera dentro do processo, sem segurar conexão do banco: quem aguarda o advisory lock ocupa uma
 * conexão, e o dono do lock precisa de outra para trabalhar. Sem este freio, N esperando a mesma chave
 * esgotam o pool e o dono nunca consegue a sua conexão.
 */

export function createKeyedLimiter(maxConcurrent: number) {
  const tails = new Map<string, Promise<unknown>>()
  const waiting: (() => void)[] = []
  let running = 0

  async function acquire(): Promise<void> {
    if (running < maxConcurrent) {
      running += 1
      return
    }
    await new Promise<void>((resolve) => waiting.push(resolve))
  }

  function release(): void {
    const next = waiting.shift()
    if (next) next()
    else running -= 1
  }

  return async function run<T>(key: string, work: () => Promise<T>): Promise<T> {
    const previous = tails.get(key) ?? Promise.resolve()
    const turn = previous.then(async () => {
      await acquire()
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

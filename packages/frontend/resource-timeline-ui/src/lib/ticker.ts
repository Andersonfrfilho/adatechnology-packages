/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Um único `setInterval` de 1 s para todos os contadores; nasce com o primeiro inscrito e morre com o último.
 */

export const TICK_INTERVAL_MS = 1000

const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined
let tickCount = 0

export function subscribeToTick(listener: () => void): () => void {
  listeners.add(listener)
  if (timer === undefined) {
    timer = setInterval(() => {
      tickCount += 1
      for (const notify of listeners) notify()
    }, TICK_INTERVAL_MS)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer !== undefined) {
      clearInterval(timer)
      timer = undefined
    }
  }
}

export const getTickSnapshot = (): number => tickCount

const noopUnsubscribe = (): void => undefined
export const subscribeToNothing = (): (() => void) => noopUnsubscribe

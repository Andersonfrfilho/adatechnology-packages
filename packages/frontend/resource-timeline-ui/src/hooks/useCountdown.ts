/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useEffect, useState } from 'react'

import { remainingUntil, type Remaining } from '../lib/countdown'

export const COUNTDOWN_TICK_MS = 1000

/** Reavalia a cada segundo, só enquanto falta tempo; parado em zero não gasta timer. */
export function useCountdown(expiresAt: string | null, now: () => Date): Remaining | undefined {
  const [current, setCurrent] = useState<Date>(() => now())

  useEffect(() => {
    if (!expiresAt) return
    setCurrent(now())
    const timer = setInterval(() => {
      const tick = now()
      setCurrent(tick)
      if (remainingUntil(expiresAt, tick).isExpired) clearInterval(timer)
    }, COUNTDOWN_TICK_MS)
    return () => clearInterval(timer)
  }, [expiresAt, now])

  return expiresAt ? remainingUntil(expiresAt, current) : undefined
}

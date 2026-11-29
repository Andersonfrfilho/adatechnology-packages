/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Daily refresh. An advisory lock lets only one instance fetch at a time; the others skip.
 * One loop with setTimeout, never setInterval: the next run is scheduled after the previous one ended.
 */

import { sql } from 'drizzle-orm'

import type { LoggerPort } from '@adatechnology/module-http'

import type { ExchangeRatesDatabase } from './database.types'
import type { ExchangeRatesService, RefreshResult } from './ExchangeRatesService'

const DEFAULT_ADVISORY_LOCK_KEY = 7_204_020
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000

export type ExchangeRatesRefreshJobParams = {
  readonly db: ExchangeRatesDatabase
  readonly service: ExchangeRatesService
  readonly intervalMilliseconds?: number
  readonly advisoryLockKey?: number
  readonly logger?: LoggerPort
}

function lockWasAcquired(result: unknown): boolean {
  const rows = Array.isArray(result) ? result : ((result as { rows?: unknown[] }).rows ?? [])
  return (rows[0] as { acquired?: unknown } | undefined)?.acquired === true
}

export class ExchangeRatesRefreshJob {
  private timer: ReturnType<typeof setTimeout> | undefined

  constructor(private readonly params: ExchangeRatesRefreshJobParams) {}

  /** `undefined` when another instance holds the lock. */
  async runOnce(): Promise<RefreshResult | undefined> {
    const key = this.params.advisoryLockKey ?? DEFAULT_ADVISORY_LOCK_KEY
    return this.params.db.transaction(async (transaction) => {
      const lock = await transaction.execute(sql`SELECT pg_try_advisory_xact_lock(${key}) AS acquired`)
      if (!lockWasAcquired(lock)) return undefined
      return this.params.service.refresh()
    })
  }

  start(): void {
    if (this.timer) return
    const interval = this.params.intervalMilliseconds ?? DAY_MILLISECONDS
    const tick = async (): Promise<void> => {
      try {
        await this.runOnce()
      } catch (error) {
        this.params.logger?.error('exchange rates refresh failed', {
          error: error instanceof Error ? error.message : 'unknown',
        })
      }
      this.timer = setTimeout(() => void tick(), interval)
      this.timer.unref()
    }
    this.timer = setTimeout(() => void tick(), 0)
    this.timer.unref()
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = undefined
  }
}

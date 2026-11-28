/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  civilDateIn,
  PurchaseDisabledError,
  type ClockPort,
  type DemandSourcePort,
  type ItemCatalogPort,
  type LoggerPort,
  type LogMeta,
  type OrderDispatchPort,
  type PayablesPort,
  type PurchaseHooks,
  type PurchaseModuleConfig,
  type StockReceiptPort,
} from '@adatechnology/purchase-contracts'

import type { PurchaseDatabase } from '../database.types'

export type PurchaseProviders = {
  readonly catalog?: ItemCatalogPort
  readonly stock?: StockReceiptPort
  readonly demand?: DemandSourcePort
  readonly payables?: PayablesPort
  readonly dispatch?: OrderDispatchPort
  readonly clock?: ClockPort
  readonly logger?: LoggerPort
}

export type PurchaseDependencies = {
  readonly db: PurchaseDatabase
  readonly config: PurchaseModuleConfig
  readonly providers: PurchaseProviders
  readonly hooks: PurchaseHooks
  readonly clock: ClockPort
  readonly logger: LoggerPort | undefined
  readonly timeZone: string
  readonly averageCostWindowDays: number
}

export type Actor = { readonly companyId: string; readonly actorId?: string }

export async function assertEnabled(dependencies: PurchaseDependencies, companyId: string): Promise<void> {
  const enabled = (await dependencies.config.isEnabledForCompany?.(companyId)) ?? true
  if (!enabled) throw new PurchaseDisabledError()
}

export function today(dependencies: PurchaseDependencies): string {
  return civilDateIn(dependencies.clock.now(), dependencies.timeZone)
}

/** Gancho do host roda depois do commit: erro é logado (só ids) e não desfaz a gravação. */
export async function runHook(
  dependencies: PurchaseDependencies,
  name: string,
  meta: LogMeta,
  run: () => void | Promise<void> | undefined,
): Promise<void> {
  try {
    await run()
  } catch (error) {
    dependencies.logger?.error(`purchase: gancho ${name} falhou`, {
      ...meta,
      error: error instanceof Error ? error.name : 'unknown',
    })
  }
}

export function actorFields(actor: Actor): { companyId: string; actorId?: string } {
  return { companyId: actor.companyId, ...(actor.actorId ? { actorId: actor.actorId } : {}) }
}

export type Page<TRow> = { readonly rows: readonly TRow[]; readonly total: number }

export function paginated<TRow, TItem>(params: {
  readonly rows: readonly TRow[]
  readonly total: number
  readonly page: number
  readonly pageSize: number
  readonly map: (row: TRow) => TItem
}) {
  return {
    data: params.rows.map(params.map),
    pagination: {
      total: params.total,
      page: params.page,
      pageSize: params.pageSize,
      totalPages: Math.max(1, Math.ceil(params.total / params.pageSize)),
    },
  }
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Composição raiz de Compras. Funciona sozinho; cada porta de `providers` liga um outro módulo (ver
 * `@adatechnology/purchase-contracts/providers`). As leituras que os outros módulos consomem ficam em
 * `useCases.insights` (a caminho, custo por item) e `useCases.suppliers.findMany` (diretório de fornecedores).
 */

import {
  PurchaseConfigMissingError,
  type ClockPort,
  type PurchaseHooks,
  type PurchaseModuleConfig,
} from '@adatechnology/purchase-contracts'

import type { PurchaseDatabase } from './database.types'
import { createInsightService, type InsightService } from './services/insights'
import { createJobService } from './services/jobs'
import { createNfeService } from './services/nfe'
import { createOrderService, type OrderService } from './services/orders'
import { createReceiptService } from './services/receipts'
import { createReportService } from './services/reports'
import { createSupplierService } from './services/suppliers'
import type { PurchaseDependencies, PurchaseProviders } from './shared/context'

export type CreatePurchaseModuleParams = {
  readonly db: PurchaseDatabase
  readonly config?: PurchaseModuleConfig
  readonly providers?: PurchaseProviders
  readonly hooks?: PurchaseHooks
}

const SYSTEM_CLOCK: ClockPort = { now: () => new Date() }
const DEFAULT_TIME_ZONE = 'America/Sao_Paulo'
const DEFAULT_AVERAGE_WINDOW_DAYS = 90

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export function createPurchaseModule(params: CreatePurchaseModuleParams) {
  if (!params.db) throw new PurchaseConfigMissingError('db')
  const config = params.config ?? {}
  const timeZone = config.timeZone ?? DEFAULT_TIME_ZONE
  if (!isTimeZone(timeZone)) throw new PurchaseConfigMissingError('timeZone')
  const windowDays = config.averageCostWindowDays ?? DEFAULT_AVERAGE_WINDOW_DAYS
  if (!Number.isInteger(windowDays) || windowDays < 1) throw new PurchaseConfigMissingError('averageCostWindowDays')
  if (
    config.priceToleranceCents !== undefined &&
    (!Number.isInteger(config.priceToleranceCents) || config.priceToleranceCents < 0)
  )
    throw new PurchaseConfigMissingError('priceToleranceCents')
  const providers = params.providers ?? {}
  if (providers.dispatch && providers.dispatch.channels.length === 0)
    throw new PurchaseConfigMissingError('providers.dispatch.channels')

  const dependencies: PurchaseDependencies = {
    db: params.db,
    config,
    providers,
    hooks: params.hooks ?? {},
    clock: providers.clock ?? SYSTEM_CLOCK,
    logger: providers.logger,
    timeZone,
    averageCostWindowDays: windowDays,
  }

  const orders: OrderService = createOrderService(dependencies)
  const insights: InsightService = createInsightService(dependencies, () => orders)
  const receipts = createReceiptService(dependencies, () => insights)

  return {
    useCases: {
      suppliers: createSupplierService(dependencies),
      orders,
      receipts,
      insights,
      reports: createReportService(dependencies),
      nfe: createNfeService(dependencies),
      jobs: createJobService(dependencies, () => insights),
    },
    config,
    /** Quais portas estão ligadas (a tela esconde o que não se aplica). */
    capabilities: {
      catalog: providers.catalog !== undefined,
      stock: providers.stock !== undefined,
      demand: providers.demand !== undefined,
      payables: providers.payables !== undefined,
      dispatchChannels: providers.dispatch ? [...providers.dispatch.channels] : [],
    },
  }
}

export type PurchaseModule = ReturnType<typeof createPurchaseModule>

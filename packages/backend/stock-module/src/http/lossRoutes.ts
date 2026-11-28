/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  lossReportQuerySchema,
  writeOffExpiredSchema,
  type LossReportQuery,
  type WriteOffExpiredData,
} from '@adatechnology/stock-contracts'
import type { ModuleRoute } from '@adatechnology/module-http'

import type { StockModule } from '../StockModule'
import { actorOf, json, requireCompany, type RouteAccess } from './requireCompany'

export function buildLossRoutes(module: StockModule, read: RouteAccess, write: RouteAccess): ModuleRoute[] {
  const { useCases } = module
  return [
    {
      ...read,
      method: 'GET',
      path: '/reports/losses',
      querySchema: lossReportQuerySchema,
      operationId: 'stockLossReport',
      summary:
        'Perdas e diferenças de inventário em dinheiro: por categoria e insumo, com série por dia, semana ou mês',
      handler: async (context) =>
        json(
          200,
          await useCases.getLossReport.execute({
            companyId: requireCompany(context),
            query: context.query as unknown as LossReportQuery,
          }),
        ),
    },
    {
      ...write,
      method: 'POST',
      path: '/batches/expired/write-offs',
      bodySchema: writeOffExpiredSchema,
      operationId: 'stockWriteOffExpired',
      summary: 'Baixa lote vencido como perda (um lote ou todos os vencidos; idempotente)',
      handler: async (context) =>
        json(
          200,
          await useCases.writeOffExpiredBatches.execute({
            ...actorOf(context),
            input: context.body as WriteOffExpiredData,
          }),
        ),
    },
  ]
}

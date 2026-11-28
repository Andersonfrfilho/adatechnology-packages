/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Rotina do host (cron diário): pedidos atrasados por empresa, avisados uma vez por dia (`last_late_alert_at`).
 */

import { inArray } from 'drizzle-orm'

import { orders } from '../schema/schema'
import { runHook, type PurchaseDependencies } from '../shared/context'
import type { InsightService } from './insights'

export type ScanLateOrdersResult = { readonly companies: number; readonly orders: number }

function daysLate(expectedAt: string, today: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${expectedAt}T00:00:00Z`)) / 86_400_000)
}

export function createJobService(dependencies: PurchaseDependencies, insights: () => InsightService) {
  return {
    async scanLateOrders(params: { readonly companyId?: string } = {}): Promise<ScanLateOrdersResult> {
      const { day, rows } = await insights().lateOrders(params)
      const fresh = rows.filter((row) => row.order.lastLateAlertAt !== day)
      const byCompany = new Map<string, typeof fresh>()
      for (const row of fresh) byCompany.set(row.order.companyId, [...(byCompany.get(row.order.companyId) ?? []), row])
      for (const [companyId, items] of byCompany) {
        const enabled = (await dependencies.config.isEnabledForCompany?.(companyId)) ?? true
        if (!enabled) continue
        await runHook(dependencies, 'onOrdersLate', { companyId }, () =>
          dependencies.hooks.onOrdersLate?.({
            companyId,
            orders: items.map((row) => ({
              orderId: row.order.id,
              number: row.order.number,
              supplierId: row.order.supplierId,
              supplierName: row.supplierName,
              expectedAt: row.order.expectedAt as string,
              daysLate: daysLate(row.order.expectedAt as string, day),
            })),
          }),
        )
        await dependencies.db
          .update(orders)
          .set({ lastLateAlertAt: day })
          .where(
            inArray(
              orders.id,
              items.map((row) => row.order.id),
            ),
          )
      }
      return { companies: byCompany.size, orders: fresh.length }
    },
  }
}

export type JobService = ReturnType<typeof createJobService>

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { OrderStatus } from '@adatechnology/purchase-contracts'

import { usePurchaseText } from '../providers/PurchaseProvider'

export function OrderStatusChip({ status, isLate }: { readonly status: OrderStatus; readonly isLate?: boolean }) {
  const { messages } = usePurchaseText()
  return (
    <span className="apu-status-group">
      <span className={`arc-chip apu-status apu-status--${status}`}>{messages[`status_${status}`]}</span>
      {isLate ? <span className="arc-chip apu-status apu-status--late">{messages.late}</span> : null}
    </span>
  )
}

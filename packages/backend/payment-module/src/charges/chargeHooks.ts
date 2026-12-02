/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { CHARGE_STATUS } from '@adatechnology/payment-contracts'
import type { ChargeStatus } from '@adatechnology/payment-contracts'

import type { ChargeDeps, ChargeHookParams, StoredCharge } from './charge.types'

/** Chargeback chama `onChargeRefunded`: o dinheiro voltou; o host distingue por `charge.status`. */
function hookFor(deps: ChargeDeps, status: ChargeStatus) {
  const { hooks } = deps
  if (status === CHARGE_STATUS.APPROVED) return hooks?.onChargeApproved
  if (status === CHARGE_STATUS.FAILED) return hooks?.onChargeFailed
  if (status === CHARGE_STATUS.AUTHORIZED) return hooks?.onChargeAuthorized
  if (status === CHARGE_STATUS.REFUNDED || status === CHARGE_STATUS.CHARGEBACK) return hooks?.onChargeRefunded
  return undefined
}

/** Chamado depois do commit. Erro do host sobe: o job tenta de novo e o host dedupa pelo `eventId`. */
export async function fireChargeHook(
  deps: ChargeDeps,
  params: ChargeHookParams,
  status: ChargeStatus = params.charge.status,
): Promise<void> {
  const hook = hookFor(deps, status)
  if (hook) await hook.call(deps.hooks, params)
}

export function localEventId(operation: string, charge: Pick<StoredCharge, 'id'>): string {
  return `local:${operation}:${charge.id}`
}

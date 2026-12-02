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

export type DeferHook = (hook: () => Promise<void>) => void

/**
 * Roda `work` sob a tranca e só DEPOIS dela solta chama os ganchos que `work` deixou na fila. O gancho é
 * código do host e pode chamar este módulo de volta (mesma chave, ou outra): com a tranca presa, travaria.
 */
export async function serializeThenFireHooks<T>(
  deps: ChargeDeps,
  key: string,
  work: (defer: DeferHook) => Promise<T>,
): Promise<T> {
  const pending: (() => Promise<void>)[] = []
  const result = await deps.store.serialize(key, () => work((hook) => pending.push(hook)))
  for (const hook of pending) {
    // Em fila, de propósito: a ordem dos ganchos é a ordem das mudanças.

    await hook()
  }
  return result
}

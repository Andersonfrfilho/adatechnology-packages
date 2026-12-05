/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cobranças avulsas (pedido, sinal de reserva, caução), ao lado das assinaturas e sem mudar a API delas.
 * O host entrega o banco, uma função que devolve o provedor DA EMPRESA (ele decifra a credencial; o módulo
 * nunca guarda chave) e, se quiser, a fila durável. O módulo não conhece reserva nem pedido: a `reference`
 * é um texto opaco do host.
 *
 * Com fila: `ingestWebhook` só grava e enfileira; registre `jobHandlers` no `createJobQueueModule`.
 * Como a fila precisa dos handlers e o módulo precisa da fila, o host passa uma fachada:
 * `queue: { schedule: (params, options) => jobs.queue.schedule(params, options) }`.
 */

import { PaymentConfigInvalidError } from '@adatechnology/payment-contracts'
import type { ClockPort, LoggerPort } from '@adatechnology/payment-contracts'

import type { PaymentDatabase } from '../database.types'
import { DEFAULT_TENANT_KEY } from './charge.constant'
import type { ChargeHooks, ChargeQueue, ResolveChargeProvider } from './charge.types'
import type { ChargeStore } from './ChargeStore'
import { DrizzleChargeStore } from './DrizzleChargeStore'
import { createChargeOperations } from './charges'
import { createRefundOperations } from './refunds'
import { createWebhookOperations } from './webhooks'

export type CreateChargeModuleParams = {
  /** O banco do host. Ignorado quando `store` é passado (teste). */
  readonly db?: PaymentDatabase
  readonly store?: ChargeStore
  /** O provedor da empresa. `undefined` = empresa sem conta ligada (o webhook responde 503). */
  readonly resolveProvider: ResolveChargeProvider
  /** A fila durável. Sem ela, o webhook é processado na própria requisição. */
  readonly queue?: ChargeQueue
  readonly hooks?: ChargeHooks
  readonly logger?: LoggerPort
  readonly clock?: ClockPort
  /** Empresa quando o host não informa (single-tenant, ou um deploy por empresa). */
  readonly defaultTenantKey?: string
}

export type ChargeModule = ReturnType<typeof createChargeModule>

export function createChargeModule(params: CreateChargeModuleParams) {
  const store = params.store ?? (params.db ? new DrizzleChargeStore(params.db) : undefined)
  if (!store) throw new PaymentConfigInvalidError('informe db (ou store, em teste)')
  const deps = {
    store,
    resolveProvider: params.resolveProvider,
    queue: params.queue,
    hooks: params.hooks,
    logger: params.logger,
    clock: params.clock,
    defaultTenantKey: params.defaultTenantKey ?? DEFAULT_TENANT_KEY,
    now: () => params.clock?.now() ?? new Date(),
  }
  const charges = createChargeOperations(deps)
  const refunds = createRefundOperations(deps, charges)
  const webhooks = createWebhookOperations(deps, charges.requireProvider)
  const { jobHandlers, ...webhookUseCases } = webhooks
  const chargeUseCases = {
    createCharge: charges.createCharge,
    cancelCharge: charges.cancelCharge,
    recordManualCharge: charges.recordManualCharge,
    preAuthorize: charges.preAuthorize,
    captureCharge: charges.captureCharge,
    getCharge: charges.getCharge,
    listByReference: charges.listByReference,
    /** O `clientSecret` atual de uma cobrança `embedded` aberta, para a página de pagamento (nunca guardado). */
    resumeEmbeddedCharge: async (params: { readonly chargeId: string; readonly tenantKey?: string }) =>
      charges.resumeEmbedded(await charges.requireCharge(params.chargeId, params.tenantKey)),
  }

  return {
    store,
    /** Registre no `createJobQueueModule({ handlers })`. */
    jobHandlers,
    useCases: { ...chargeUseCases, ...refunds, ...webhookUseCases },
  } as const
}

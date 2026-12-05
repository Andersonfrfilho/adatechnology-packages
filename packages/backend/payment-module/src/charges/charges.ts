/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cobrança avulsa: criar, cancelar, registrar no balcão, pré-autorizar e capturar. Quem fala com o
 * provedor roda dentro de `store.serialize(chave)`, porque o "procurar e depois criar" dele não é atômico.
 */

import {
  CHARGE_STATUS,
  PaymentChargeConflictError,
  PaymentProviderCapabilityMissingError,
  PaymentProviderNotConfiguredError,
  CHARGE_KIND,
  supportsPreAuthorization,
  supportsResume,
} from '@adatechnology/payment-contracts'
import type {
  Charge,
  ChargeCapablePaymentProvider,
  ChargePayer,
  ChargeStatus,
  Money,
} from '@adatechnology/payment-contracts'

import { CHARGE_KIND_DESK, CHARGE_PROVIDER_MANUAL, MANUAL_CHARGE_METHOD_VALUES } from './charge.constant'
import type { ManualChargeMethod } from './charge.constant'
import { ChargeInvalidStateError, ChargeNotFoundError, ChargeValidationError } from './charge.errors'
import type { ChargeDeps, NewCharge, StoredCharge } from './charge.types'
import { fireChargeHook, localEventId, serializeThenFireHooks } from './chargeHooks'
import type { DeferHook } from './chargeHooks'
import { assertMoney, assertNonEmpty } from './chargeValidation'

export type CreateChargeInput = {
  readonly tenantKey?: string
  readonly provider: string
  readonly kind: Charge['kind']
  readonly amount: Money
  /** Opaca: `reservation:<id>`. */
  readonly reference: string
  /** Para que serve (`deposit`, `balance`...): o módulo só guarda. */
  readonly purpose: string
  /** Texto do extrato do pagador. */
  readonly description: string
  readonly idempotencyKey: string
  readonly expiresAt: Date
  readonly notificationUrl?: string | undefined
  readonly maxInstallments?: number | undefined
  readonly payer?: ChargePayer | undefined
}

export type PreAuthorizeInput = Omit<CreateChargeInput, 'kind' | 'expiresAt' | 'maxInstallments'> & {
  readonly cardToken: string
  readonly payerIp: string
}

export type RecordManualChargeInput = {
  readonly tenantKey?: string
  readonly reference: string
  readonly purpose: string
  readonly amount: Money
  readonly method: string
  readonly recordedBy: string
  readonly idempotencyKey: string
  /** Chave do comprovante no bucket do host. */
  readonly receiptObjectKey?: string | undefined
}

export type ChargeResult = {
  readonly charge: StoredCharge
  readonly created: boolean
  /**
   * Só na cobrança `embedded` ainda aberta: o segredo do componente do provedor para o navegador
   * confirmar. Nunca guardado aqui; na repetição da chamada vem de `resumeCharge` do provedor.
   */
  readonly embedded?: { readonly clientSecret: string } | undefined
}

export function createChargeOperations(deps: ChargeDeps) {
  const { store } = deps

  async function requireProvider(tenantKey: string, name: string): Promise<ChargeCapablePaymentProvider> {
    const provider = await deps.resolveProvider({ tenantKey, provider: name })
    if (!provider || !provider.isConfigured()) throw new PaymentProviderNotConfiguredError(name)
    return provider
  }

  /** Com `tenantKey`, cobrança de outra empresa é "não encontrada" (nunca revela que existe). */
  async function requireCharge(id: string, tenantKey?: string): Promise<StoredCharge> {
    const charge = await store.findChargeById(id)
    if (!charge || (tenantKey !== undefined && charge.tenantKey !== tenantKey)) throw new ChargeNotFoundError(id)
    return charge
  }

  function assertSameIntent(
    existing: StoredCharge,
    input: Pick<CreateChargeInput, 'tenantKey' | 'provider' | 'amount' | 'reference'> & { kind?: string },
  ) {
    const same =
      existing.provider === input.provider &&
      existing.tenantKey === (input.tenantKey ?? deps.defaultTenantKey) &&
      existing.reference === input.reference &&
      existing.amountCents === input.amount.cents &&
      existing.currency === input.amount.currency &&
      (input.kind === undefined || existing.kind === input.kind)
    if (!same)
      throw new PaymentChargeConflictError(input.provider, 'a chave de idempotência já foi usada com outros dados')
  }

  function toNewCharge(input: CreateChargeInput | PreAuthorizeInput, remote: Charge): NewCharge {
    return {
      tenantKey: input.tenantKey ?? deps.defaultTenantKey,
      reference: input.reference,
      purpose: input.purpose,
      kind: remote.kind,
      manualMethod: null,
      amountCents: remote.amount.cents,
      currency: remote.amount.currency,
      status: remote.status,
      statusReason: null,
      provider: remote.provider,
      providerChargeId: remote.id,
      providerPaymentId: null,
      paymentMethod: remote.paymentMethod,
      dueAt: remote.expiresAt,
      idempotencyKey: input.idempotencyKey,
      payer: { name: input.payer?.name ?? null, email: input.payer?.email ?? null },
      pix: remote.pix ?? null,
      paymentUrl: remote.paymentUrl ?? null,
      boleto: remote.boleto ?? null,
      recordedBy: null,
      receiptObjectKey: null,
    }
  }

  function assertCommon(input: CreateChargeInput | PreAuthorizeInput) {
    assertMoney(input.amount)
    assertNonEmpty(input.reference, 'reference')
    assertNonEmpty(input.purpose, 'purpose')
    assertNonEmpty(input.idempotencyKey, 'idempotencyKey')
  }

  async function applyLocalStatus(params: {
    readonly defer: DeferHook
    readonly charge: StoredCharge
    readonly to: ChargeStatus
    readonly operation: string
    readonly reason?: string
    readonly providerPaymentId?: string
  }): Promise<StoredCharge> {
    const result = await store.transitionCharge({
      id: params.charge.id,
      to: params.to,
      reason: params.reason,
      providerPaymentId: params.providerPaymentId,
      at: deps.now(),
    })
    if (result.changed) {
      params.defer(() =>
        fireChargeHook(deps, {
          charge: result.charge,
          eventId: localEventId(params.operation, result.charge),
          previousStatus: result.previousStatus,
        }),
      )
    }
    return result.charge
  }

  /** O segredo do `embedded` não é guardado: quem volta à página recebe o atual, lido no provedor. */
  async function resumeEmbedded(charge: StoredCharge): Promise<{ readonly clientSecret: string } | undefined> {
    if (charge.kind !== CHARGE_KIND.EMBEDDED || charge.status !== CHARGE_STATUS.PENDING || !charge.providerChargeId)
      return undefined
    const provider = await requireProvider(charge.tenantKey, charge.provider)
    if (!supportsResume(provider)) return undefined
    const remote = await provider.resumeCharge({ id: charge.providerChargeId })
    return remote.embedded
  }

  return {
    applyLocalStatus,
    resumeEmbedded,
    requireCharge,
    requireProvider,

    /** Repetir a chamada com a mesma chave devolve a cobrança que já existe, sem falar de novo com o provedor. */
    async createCharge(input: CreateChargeInput): Promise<ChargeResult> {
      assertCommon(input)
      const tenantKey = input.tenantKey ?? deps.defaultTenantKey
      return store.serialize(input.idempotencyKey, async () => {
        const existing = await store.findChargeByKey({ tenantKey, idempotencyKey: input.idempotencyKey })
        if (existing) {
          assertSameIntent(existing, input)
          return { charge: existing, created: false, embedded: await resumeEmbedded(existing) }
        }
        const provider = await requireProvider(tenantKey, input.provider)
        if (!provider.chargeKinds.includes(input.kind)) {
          throw new PaymentProviderCapabilityMissingError(provider.name, `cobrança ${input.kind}`)
        }
        const remote = await provider.createCharge({
          kind: input.kind,
          amount: input.amount,
          reference: input.reference,
          description: input.description,
          idempotencyKey: input.idempotencyKey,
          expiresAt: input.expiresAt,
          notificationUrl: input.notificationUrl,
          maxInstallments: input.maxInstallments,
          payer: input.payer,
        })
        const { row, created } = await store.insertCharge(toNewCharge({ ...input, tenantKey }, remote))
        deps.logger?.info('payment: cobrança criada', { chargeId: row.id, provider: provider.name, kind: row.kind })
        return { charge: row, created, embedded: remote.embedded }
      })
    },

    /** Cancela cobrança que ainda não foi paga. Vira `failed` com motivo `cancelled`. */
    async cancelCharge(params: { readonly chargeId: string; readonly tenantKey?: string }): Promise<StoredCharge> {
      return serializeThenFireHooks(deps, `charge:${params.chargeId}`, async (defer) => {
        const charge = await requireCharge(params.chargeId, params.tenantKey)
        if (charge.status === CHARGE_STATUS.FAILED && charge.statusReason === 'cancelled') return charge
        const open: ChargeStatus[] = [CHARGE_STATUS.PENDING, CHARGE_STATUS.AUTHORIZED]
        if (!open.includes(charge.status) || charge.provider === CHARGE_PROVIDER_MANUAL) {
          throw new ChargeInvalidStateError({ id: charge.id, status: charge.status, operation: 'cancelar' })
        }
        const provider = await requireProvider(charge.tenantKey, charge.provider)
        if (!provider.cancelCharge)
          throw new PaymentProviderCapabilityMissingError(provider.name, 'cancelamento de cobrança')
        await provider.cancelCharge({ id: charge.providerChargeId ?? '' })
        return applyLocalStatus({ defer, charge, to: CHARGE_STATUS.FAILED, operation: 'cancel', reason: 'cancelled' })
      })
    },

    /** Balcão: só registro de débito, dinheiro ou transferência. Pix, cartão e boleto à mão não existem. */
    async recordManualCharge(input: RecordManualChargeInput): Promise<ChargeResult> {
      assertMoney(input.amount)
      assertNonEmpty(input.reference, 'reference')
      assertNonEmpty(input.purpose, 'purpose')
      assertNonEmpty(input.idempotencyKey, 'idempotencyKey')
      assertNonEmpty(input.recordedBy, 'recordedBy')
      if (!MANUAL_CHARGE_METHOD_VALUES.includes(input.method as ManualChargeMethod)) {
        throw new ChargeValidationError(
          `forma "${input.method}" não pode ser registrada à mão; só ${MANUAL_CHARGE_METHOD_VALUES.join(', ')}`,
        )
      }
      const tenantKey = input.tenantKey ?? deps.defaultTenantKey
      return serializeThenFireHooks(deps, input.idempotencyKey, async (defer) => {
        const existing = await store.findChargeByKey({ tenantKey, idempotencyKey: input.idempotencyKey })
        if (existing) {
          assertSameIntent(existing, { ...input, provider: CHARGE_PROVIDER_MANUAL, kind: CHARGE_KIND_DESK })
          return { charge: existing, created: false }
        }
        const { row, created } = await store.insertCharge({
          tenantKey,
          reference: input.reference,
          purpose: input.purpose,
          kind: CHARGE_KIND_DESK,
          manualMethod: input.method as ManualChargeMethod,
          amountCents: input.amount.cents,
          currency: input.amount.currency,
          status: CHARGE_STATUS.APPROVED,
          statusReason: null,
          provider: CHARGE_PROVIDER_MANUAL,
          providerChargeId: null,
          providerPaymentId: null,
          paymentMethod: null,
          dueAt: null,
          idempotencyKey: input.idempotencyKey,
          payer: { name: null, email: null },
          pix: null,
          paymentUrl: null,
          boleto: null,
          recordedBy: input.recordedBy,
          receiptObjectKey: input.receiptObjectKey ?? null,
        })
        if (created) {
          defer(() =>
            fireChargeHook(deps, { charge: row, eventId: localEventId('manual', row), previousStatus: undefined }),
          )
        }
        return { charge: row, created }
      })
    },

    /** Caução: reserva o valor no cartão sem cobrar. O token do cartão não é guardado. */
    async preAuthorize(input: PreAuthorizeInput): Promise<ChargeResult> {
      assertCommon(input)
      assertNonEmpty(input.cardToken, 'cardToken')
      assertNonEmpty(input.payerIp, 'payerIp')
      const tenantKey = input.tenantKey ?? deps.defaultTenantKey
      return store.serialize(input.idempotencyKey, async () => {
        const existing = await store.findChargeByKey({ tenantKey, idempotencyKey: input.idempotencyKey })
        if (existing) {
          assertSameIntent(existing, input)
          return { charge: existing, created: false, embedded: await resumeEmbedded(existing) }
        }
        const provider = await requireProvider(tenantKey, input.provider)
        if (!supportsPreAuthorization(provider)) {
          throw new PaymentProviderCapabilityMissingError(provider.name, 'pré-autorização')
        }
        const remote = await provider.preAuthorize({
          amount: input.amount,
          reference: input.reference,
          description: input.description,
          idempotencyKey: input.idempotencyKey,
          cardToken: input.cardToken,
          payerIp: input.payerIp,
          payer: input.payer,
          notificationUrl: input.notificationUrl,
        })
        const { row, created } = await store.insertCharge({
          ...toNewCharge({ ...input, tenantKey }, remote),
          providerPaymentId: remote.id,
        })
        return { charge: row, created }
      })
    },

    /** Captura a caução (o valor inteiro, se o provedor não faz parcial). Já aprovada: devolve como está. */
    async captureCharge(params: {
      readonly chargeId: string
      readonly tenantKey?: string
      readonly amount?: Money | undefined
    }): Promise<StoredCharge> {
      return serializeThenFireHooks(deps, `charge:${params.chargeId}`, async (defer) => {
        const charge = await requireCharge(params.chargeId, params.tenantKey)
        if (charge.status === CHARGE_STATUS.APPROVED) return charge
        if (charge.status !== CHARGE_STATUS.AUTHORIZED) {
          throw new ChargeInvalidStateError({ id: charge.id, status: charge.status, operation: 'capturar' })
        }
        const provider = await requireProvider(charge.tenantKey, charge.provider)
        if (!supportsPreAuthorization(provider)) {
          throw new PaymentProviderCapabilityMissingError(provider.name, 'captura')
        }
        if (params.amount) assertMoney(params.amount)
        const remote = await provider.captureCharge({
          id: charge.providerChargeId ?? '',
          amount: params.amount,
          idempotencyKey: `capture:${charge.id}`,
        })
        return applyLocalStatus({
          defer,
          charge,
          to: remote.status,
          operation: 'capture',
          providerPaymentId: remote.id,
        })
      })
    },

    /** Sempre da empresa informada (padrão: a do módulo): outra empresa é 404. */
    async getCharge(params: { readonly id: string; readonly tenantKey?: string }): Promise<StoredCharge> {
      return requireCharge(params.id, params.tenantKey ?? deps.defaultTenantKey)
    },

    async listByReference(params: {
      readonly tenantKey?: string
      readonly reference: string
    }): Promise<readonly StoredCharge[]> {
      return store.listChargesByReference({
        tenantKey: params.tenantKey ?? deps.defaultTenantKey,
        reference: params.reference,
      })
    },
  }
}

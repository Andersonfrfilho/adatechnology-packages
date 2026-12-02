/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Criação das cobranças: Pix, boleto, link de cartão e pré-autorização.
 */

import {
  CHARGE_KIND,
  PAYMENT_METHOD,
  PaymentConfigInvalidError,
  PaymentProviderCapabilityMissingError,
} from '@adatechnology/payment-contracts'
import type { Charge, CreateChargeParams, PreAuthorizeParams } from '@adatechnology/payment-contracts'

import type { ResolvedAsaasConfig } from './asaasConfig'
import { ASAAS_CARD_REQUEST_TIMEOUT_MS, ASAAS_PROVIDER_NAME } from './asaasConstants'
import { findOrCreateCustomer } from './asaasCustomers'
import type { AsaasHttpClient } from './asaasHttpClient'
import { chargeBase, encodeExternalReference, parseAsaasDate, toReais } from './asaasMappers'
import { assertValidChargeParams, createAsaasPaymentCreation } from './asaasPaymentCreation'
import { createAsaasPaymentLinkCharge } from './asaasPaymentLinkCharge'
import { identificationFieldSchema, pixQrCodeSchema } from './asaasSchemas'

export function createAsaasCharges(config: ResolvedAsaasConfig, client: AsaasHttpClient) {
  const creation = createAsaasPaymentCreation(config, client)
  const createPaymentLink = createAsaasPaymentLinkCharge(client, creation.dueDateOf)

  async function createPix(params: CreateChargeParams): Promise<Charge> {
    const externalReference = encodeExternalReference(params.reference, params.idempotencyKey)
    const dueDate = creation.dueDateOf(params.expiresAt)
    const customer = await findOrCreateCustomer(client, params.payer)
    const payment = await creation.createOrFind({
      externalReference,
      billingType: 'PIX',
      value: toReais(params.amount.cents),
      body: { customer, dueDate, description: params.description },
    })
    const qrCode = await client.request(
      { method: 'GET', path: `/payments/${encodeURIComponent(payment.id)}/pixQrCode` },
      pixQrCodeSchema,
    )
    return {
      ...chargeBase(payment, { kind: CHARGE_KIND.PIX, amount: params.amount, reference: params.reference }),
      expiresAt: parseAsaasDate(qrCode.expirationDate) ?? params.expiresAt,
      pix: {
        copyPaste: qrCode.payload,
        qrCodeBase64: qrCode.encodedImage ?? null,
        ticketUrl: payment.invoiceUrl ?? null,
      },
    }
  }

  async function createBoleto(params: CreateChargeParams): Promise<Charge> {
    if (!params.payer?.document) throw new PaymentConfigInvalidError('o boleto exige payer.document (CPF ou CNPJ)')
    const externalReference = encodeExternalReference(params.reference, params.idempotencyKey)
    const dueDate = creation.dueDateOf(params.expiresAt)
    const customer = await findOrCreateCustomer(client, params.payer)
    const payment = await creation.createOrFind({
      externalReference,
      billingType: 'BOLETO',
      value: toReais(params.amount.cents),
      body: { customer, dueDate, description: params.description },
    })
    const slip = await client.request(
      { method: 'GET', path: `/payments/${encodeURIComponent(payment.id)}/identificationField` },
      identificationFieldSchema,
    )
    return {
      ...chargeBase(payment, { kind: CHARGE_KIND.BOLETO, amount: params.amount, reference: params.reference }),
      expiresAt: parseAsaasDate(payment.dueDate) ?? params.expiresAt,
      boleto: {
        url: payment.bankSlipUrl ?? null,
        identificationField: slip.identificationField ?? null,
        barCode: slip.barCode ?? null,
      },
      paymentUrl: payment.invoiceUrl ?? undefined,
    }
  }

  async function preAuthorize(params: PreAuthorizeParams): Promise<Charge> {
    assertValidChargeParams(params)
    const externalReference = encodeExternalReference(params.reference, params.idempotencyKey)
    const customer = await findOrCreateCustomer(client, params.payer)
    const payment = await creation.createOrFind({
      externalReference,
      billingType: 'CREDIT_CARD',
      value: toReais(params.amount.cents),
      timeoutMs: ASAAS_CARD_REQUEST_TIMEOUT_MS,
      body: {
        customer,
        dueDate: creation.dueDateOf(config.clock.now()),
        description: params.description,
        creditCardToken: params.cardToken,
        remoteIp: params.payerIp,
        authorizeOnly: true,
      },
    })
    return {
      // O contrato não tem um "tipo cartão avulso": a caução reaproveita `payment_link` sem URL.
      ...chargeBase(payment, { kind: CHARGE_KIND.PAYMENT_LINK, amount: params.amount, reference: params.reference }),
      expiresAt: null,
      paymentMethod: PAYMENT_METHOD.CREDIT_CARD,
    }
  }

  return {
    preAuthorize,
    async create(params: CreateChargeParams): Promise<Charge> {
      assertValidChargeParams(params)
      if (params.kind === CHARGE_KIND.PIX) return createPix(params)
      if (params.kind === CHARGE_KIND.BOLETO) return createBoleto(params)
      if (params.kind === CHARGE_KIND.PAYMENT_LINK) return createPaymentLink(params)
      throw new PaymentProviderCapabilityMissingError(ASAAS_PROVIDER_NAME, `cobrança ${String(params.kind)}`)
    },
  }
}

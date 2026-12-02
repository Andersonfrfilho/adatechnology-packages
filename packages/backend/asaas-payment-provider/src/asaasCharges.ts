/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Criação das cobranças: Pix, boleto, link de cartão e pré-autorização. Cada criação procura antes
 * pelo `externalReference` (referência + chave de idempotência): repetir a chamada devolve a cobrança
 * que já existe em vez de gerar outra.
 */

import {
  CHARGE_KIND,
  CHARGE_STATUS,
  PAYMENT_METHOD,
  PaymentConfigInvalidError,
  PaymentProviderCapabilityMissingError,
} from '@adatechnology/payment-contracts'
import type { Charge, CreateChargeParams, PreAuthorizeParams } from '@adatechnology/payment-contracts'

import type { ResolvedAsaasConfig } from './asaasConfig'
import { ASAAS_PROVIDER_NAME, ASAAS_REFERENCE_SEPARATOR } from './asaasConstants'
import type { AsaasHttpClient } from './asaasHttpClient'
import { chargeBase, encodeExternalReference, parseAsaasDate, toAsaasDate, toReais } from './asaasMappers'
import { findOrCreateCustomer } from './asaasCustomers'
import {
  identificationFieldSchema,
  paymentLinkListSchema,
  paymentLinkSchema,
  paymentListSchema,
  paymentSchema,
  pixQrCodeSchema,
} from './asaasSchemas'
import type { AsaasPayment } from './asaasSchemas'

function assertValidParams(params: Pick<CreateChargeParams, 'amount' | 'idempotencyKey'>): void {
  if (!Number.isInteger(params.amount.cents) || params.amount.cents <= 0) {
    throw new PaymentConfigInvalidError('valor da cobrança precisa ser inteiro em centavos e maior que zero')
  }
  if (params.idempotencyKey.includes(ASAAS_REFERENCE_SEPARATOR)) {
    throw new PaymentConfigInvalidError(`a chave de idempotência não pode conter "${ASAAS_REFERENCE_SEPARATOR}"`)
  }
}

export function createAsaasCharges(config: ResolvedAsaasConfig, client: AsaasHttpClient) {
  async function findPayment(externalReference: string): Promise<AsaasPayment | undefined> {
    const list = await client.request(
      { method: 'GET', path: '/payments', query: { externalReference, limit: '1' } },
      paymentListSchema,
    )
    return list.data[0]
  }

  async function createPayment(body: Record<string, unknown>, externalReference: string): Promise<AsaasPayment> {
    const existing = await findPayment(externalReference)
    if (existing) return existing
    return client.request({ method: 'POST', path: '/payments', body: { ...body, externalReference } }, paymentSchema)
  }

  function dueDateOf(expiresAt: Date): string {
    const dueDate = toAsaasDate(expiresAt)
    if (dueDate < toAsaasDate(config.clock.now())) {
      throw new PaymentConfigInvalidError('expiresAt já passou')
    }
    return dueDate
  }

  async function createPix(params: CreateChargeParams): Promise<Charge> {
    const dueDate = dueDateOf(params.expiresAt)
    const customer = await findOrCreateCustomer(client, params.payer)
    const payment = await createPayment(
      {
        customer,
        billingType: 'PIX',
        value: toReais(params.amount.cents),
        dueDate,
        description: params.description,
      },
      encodeExternalReference(params.reference, params.idempotencyKey),
    )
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
    const dueDate = dueDateOf(params.expiresAt)
    const customer = await findOrCreateCustomer(client, params.payer)
    const payment = await createPayment(
      {
        customer,
        billingType: 'BOLETO',
        value: toReais(params.amount.cents),
        dueDate,
        description: params.description,
      },
      encodeExternalReference(params.reference, params.idempotencyKey),
    )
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

  async function createPaymentLink(params: CreateChargeParams): Promise<Charge> {
    const externalReference = encodeExternalReference(params.reference, params.idempotencyKey)
    const maxInstallments = params.maxInstallments ?? 1
    if (!Number.isInteger(maxInstallments) || maxInstallments < 1) {
      throw new PaymentConfigInvalidError('maxInstallments precisa ser inteiro e maior que zero')
    }
    const existing = await client.request(
      { method: 'GET', path: '/paymentLinks', query: { externalReference, limit: '1' } },
      paymentLinkListSchema,
    )
    const link =
      existing.data[0] ??
      (await client.request(
        {
          method: 'POST',
          path: '/paymentLinks',
          body: {
            name: params.description.slice(0, 255),
            description: params.description,
            value: toReais(params.amount.cents),
            billingType: 'CREDIT_CARD',
            chargeType: maxInstallments > 1 ? 'INSTALLMENT' : 'DETACHED',
            ...(maxInstallments > 1 ? { maxInstallmentCount: maxInstallments } : {}),
            endDate: dueDateOf(params.expiresAt),
            externalReference,
            notificationEnabled: false,
          },
        },
        paymentLinkSchema,
      ))
    if (!link.url) throw new PaymentConfigInvalidError('o Asaas não devolveu a URL do link de pagamento')
    return {
      provider: ASAAS_PROVIDER_NAME,
      id: link.id,
      kind: CHARGE_KIND.PAYMENT_LINK,
      status: CHARGE_STATUS.PENDING,
      amount: params.amount,
      reference: params.reference,
      expiresAt: parseAsaasDate(link.endDate) ?? params.expiresAt,
      paymentUrl: link.url,
      paymentMethod: null,
    }
  }

  async function preAuthorize(params: PreAuthorizeParams): Promise<Charge> {
    assertValidParams(params)
    const customer = await findOrCreateCustomer(client, params.payer)
    const today = toAsaasDate(config.clock.now())
    const payment = await createPayment(
      {
        customer,
        billingType: 'CREDIT_CARD',
        value: toReais(params.amount.cents),
        dueDate: today,
        description: params.description,
        creditCardToken: params.cardToken,
        remoteIp: params.payerIp,
        authorizeOnly: true,
      },
      encodeExternalReference(params.reference, params.idempotencyKey),
    )
    return {
      ...chargeBase(payment, { kind: CHARGE_KIND.PAYMENT_LINK, amount: params.amount, reference: params.reference }),
      expiresAt: null,
      paymentMethod: PAYMENT_METHOD.CREDIT_CARD,
    }
  }

  return {
    preAuthorize,
    async create(params: CreateChargeParams): Promise<Charge> {
      assertValidParams(params)
      if (params.kind === CHARGE_KIND.PIX) return createPix(params)
      if (params.kind === CHARGE_KIND.BOLETO) return createBoleto(params)
      if (params.kind === CHARGE_KIND.PAYMENT_LINK) return createPaymentLink(params)
      throw new PaymentProviderCapabilityMissingError(ASAAS_PROVIDER_NAME, `cobrança ${String(params.kind)}`)
    },
  }
}

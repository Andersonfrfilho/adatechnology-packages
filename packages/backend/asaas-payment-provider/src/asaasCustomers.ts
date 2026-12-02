/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cliente do Asaas: procura por CPF/CNPJ antes de criar, para reaproveitar o cadastro.
 */

import type { ChargePayer } from '@adatechnology/payment-contracts'

import type { AsaasHttpClient } from './asaasHttpClient'
import { customerListSchema, customerSchema } from './asaasSchemas'

const ANONYMOUS_PAYER_NAME = 'Cliente'

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

export async function findOrCreateCustomer(client: AsaasHttpClient, payer: ChargePayer | undefined): Promise<string> {
  const document = payer?.document ? digitsOnly(payer.document) : undefined
  const email = payer?.email?.trim()
  // Só o documento identifica a pessoa; e-mail repete entre pessoas, então sem documento cria cliente novo.
  if (document) {
    const found = await client.request(
      { method: 'GET', path: '/customers', query: { cpfCnpj: document, limit: '1' } },
      customerListSchema,
    )
    const existing = found.data[0]
    if (existing) return existing.id
  }
  const created = await client.request(
    {
      method: 'POST',
      path: '/customers',
      body: {
        name: payer?.name?.trim() || ANONYMOUS_PAYER_NAME,
        ...(document ? { cpfCnpj: document } : {}),
        ...(email ? { email } : {}),
        // As mensagens ao pagador são do host, não do Asaas.
        notificationDisabled: true,
      },
    },
    customerSchema,
  )
  return created.id
}

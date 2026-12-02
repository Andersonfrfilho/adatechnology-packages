/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Fumaça contra o sandbox real do Asaas. Pulado sem `ASAAS_SANDBOX_API_KEY`; a chave nunca é impressa.
 */

import { describe, expect, test } from 'bun:test'

import { createAsaasPaymentProvider } from './AsaasPaymentProvider'

const apiKey = process.env['ASAAS_SANDBOX_API_KEY']
const smoke = apiKey ? describe : describe.skip

smoke('sandbox do Asaas', () => {
  test('gera uma cobrança Pix com copia-e-cola', async () => {
    const provider = createAsaasPaymentProvider({
      apiKey: apiKey ?? '',
      environment: 'sandbox',
      webhookToken: 'token-de-fumaca-com-mais-de-32-caracteres',
    })
    const stamp = Date.now()
    const charge = await provider.createCharge({
      kind: 'pix',
      amount: { cents: 500, currency: 'BRL' },
      reference: `smoke-${stamp}`,
      description: 'Fumaça do plugin',
      idempotencyKey: `smoke-${stamp}-pix`,
      expiresAt: new Date(Date.now() + 24 * 3_600_000),
      payer: { name: 'Teste Sandbox', document: '24971563792' },
    })
    expect(charge.pix?.copyPaste.length).toBeGreaterThan(20)
    await provider.cancelCharge?.({ id: charge.id })
  })
})

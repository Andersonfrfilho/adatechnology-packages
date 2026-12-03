/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Interações no DOM (happy-dom): envio com sucesso, recusa da API e validação dos formulários.
 */

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { act } from 'react'

import { setupDom, wait, type DomHarness } from '../domHarness.test-helper'
import { createFakePaymentsApi } from '../fixtures/fakePaymentsApi'
import { FIXTURE_APPROVED_CHARGE } from '../fixtures/paymentFixtures'
import { PaymentsProvider } from '../providers/PaymentsProvider'
import type { PaymentsAdminApi, RecordDeskChargeInput } from '../providers/types'
import { DeskRecordForm } from './DeskRecordForm'
import { ProviderConnectionForm } from './ProviderConnectionForm'

let dom: DomHarness

beforeAll(async () => {
  dom = await setupDom()
})
afterAll(() => dom.teardown())

function submit(container: HTMLElement): void {
  const form = container.querySelector('form')!
  act(() => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}

function type(container: HTMLElement, selector: string, value: string): void {
  const input = container.querySelector<HTMLInputElement>(selector)!
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  act(() => {
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('registro de balcão', () => {
  const charge = FIXTURE_APPROVED_CHARGE

  function mountDesk(recordDeskCharge: PaymentsAdminApi['recordDeskCharge'], onRecorded: () => void) {
    const api: PaymentsAdminApi = { ...createFakePaymentsApi(), ...(recordDeskCharge ? { recordDeskCharge } : {}) }
    return dom.mount(
      <PaymentsProvider adminApi={api}>
        <DeskRecordForm charge={charge} onRecorded={onRecorded} />
      </PaymentsProvider>,
    )
  }

  it('envia referência, finalidade e valor da cobrança e avisa quem chamou', async () => {
    const calls: RecordDeskChargeInput[] = []
    let recorded = 0
    const { container, unmount } = mountDesk(
      async (input) => void calls.push(input),
      () => (recorded += 1),
    )
    submit(container)
    await wait(0)
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({
      reference: charge.reference,
      purpose: charge.purpose,
      amountCents: charge.amountCents,
    })
    expect(recorded).toBe(1)
    expect(container.querySelector('[role="status"]')).not.toBeNull()
    unmount()
  })

  it('recusa da API aparece em alerta e não avisa sucesso', async () => {
    let recorded = 0
    const { container, unmount } = mountDesk(
      async () => {
        throw new Error('boom')
      },
      () => (recorded += 1),
    )
    submit(container)
    await wait(0)
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
    expect(container.querySelector('[role="status"]')).toBeNull()
    expect(recorded).toBe(0)
    unmount()
  })

  it('valor zerado mostra o erro no campo e não chama a API', async () => {
    const calls: RecordDeskChargeInput[] = []
    const { container, unmount } = mountDesk(
      async (input) => void calls.push(input),
      () => undefined,
    )
    type(container, '#apy-desk-amount', '')
    submit(container)
    await wait(0)
    expect(calls).toHaveLength(0)
    expect(container.textContent).toContain('Informe o valor recebido.')
    unmount()
  })
})

describe('conexão do provedor (interação)', () => {
  const fields = [
    { key: 'label', label: 'Nome da conta', isRequired: true },
    { key: 'token', label: 'Chave de acesso', isSecret: true, isRequired: true },
  ]

  it('campo obrigatório vazio bloqueia o envio e nomeia o campo', async () => {
    let saved = 0
    const { container, unmount } = dom.mount(
      <PaymentsProvider>
        <ProviderConnectionForm providerName="Provedor" fields={fields} onSave={async () => void (saved += 1)} />
      </PaymentsProvider>,
    )
    submit(container)
    await wait(0)
    expect(saved).toBe(0)
    expect(container.textContent).toContain('Nome da conta')
    unmount()
  })

  it('envia o segredo digitado, depois limpa o campo e mostra "Configurado"', async () => {
    const received: Record<string, string>[] = []
    const { container, unmount } = dom.mount(
      <PaymentsProvider>
        <ProviderConnectionForm
          providerName="Provedor"
          fields={fields}
          onSave={async (values) => void received.push({ ...values })}
        />
      </PaymentsProvider>,
    )
    type(container, '#apy-provider-label', 'Conta A')
    type(container, '#apy-provider-token', 'segredo-novo')
    submit(container)
    await wait(0)
    expect(received).toEqual([{ label: 'Conta A', token: 'segredo-novo' }])
    expect(container.querySelector<HTMLInputElement>('#apy-provider-token')!.value).toBe('')
    expect(container.textContent).toContain('Configurado')
    unmount()
  })

  it('falha ao salvar e teste reprovado aparecem em alerta', async () => {
    const { container, unmount } = dom.mount(
      <PaymentsProvider>
        <ProviderConnectionForm
          providerName="Provedor"
          fields={fields}
          initialValues={{ label: 'Conta A' }}
          onSave={async () => {
            throw new Error('recusou')
          }}
          onTest={async () => ({ isOk: false, message: 'chave inválida' })}
        />
      </PaymentsProvider>,
    )
    type(container, '#apy-provider-token', 'x')
    submit(container)
    await wait(0)
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
    const testButton = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === 'Testar conexão',
    )!
    act(() => {
      testButton.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    await wait(0)
    expect(container.textContent).toContain('chave inválida')
    unmount()
  })
})

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Correções da revisão de telas: caixa de seleção da casa, rótulos sem texto técnico, motivo do aviso
 * montado de dados estruturados, aviso do estorno em região viva e contraste derivado dos tokens.
 */

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { act, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { setupDom, type DomHarness } from '../domHarness.test-helper'
import { createFakePaymentsApi } from '../fixtures/fakePaymentsApi'
import {
  FIXTURE_ACTOR,
  FIXTURE_APPROVED_CHARGE,
  FIXTURE_NOW,
  FIXTURE_WEBHOOK_EVENTS,
} from '../fixtures/paymentFixtures'
import { webhookReasonText, webhookTypeLabel } from '../lib/webhookLabels'
import { PaymentsProvider, usePaymentsText, type PaymentsProviderProps } from '../providers/PaymentsProvider'
import type { WebhookEvent } from '../types/payments.types'
import { ChargeSummary } from './ChargeSummary'
import { Checkbox } from './Checkbox'
import { RefundProposeForm } from './RefundProposeForm'
import { WebhookEventRows } from './WebhookEventRows'

const api = createFakePaymentsApi()
const NOW = () => new Date(FIXTURE_NOW)
const noop = () => undefined

const Providers = ({ children, ...props }: Partial<PaymentsProviderProps> & { children: ReactNode }) => (
  <PaymentsProvider adminApi={api} actorId={FIXTURE_ACTOR} now={NOW} {...props}>
    {children}
  </PaymentsProvider>
)
const render = (node: ReactNode, props: Partial<PaymentsProviderProps> = {}) =>
  renderToStaticMarkup(<Providers {...props}>{node}</Providers>)

let dom: DomHarness
beforeAll(async () => {
  dom = await setupDom()
})
afterAll(() => dom.teardown())

describe('caixa de seleção da casa', () => {
  it('é um input de verdade com rótulo, e a caixa desenhada é escondida do leitor de tela', () => {
    const html = render(<Checkbox label="Selecionar Pedido 1" isChecked onChange={noop} />)
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('aria-label="Selecionar Pedido 1"')
    expect(html).toContain('class="apy-checkbox-input"')
    expect(html).toContain('class="apy-checkbox-box" aria-hidden="true"')
  })

  it('alterna pelo clique e fica marcada conforme o estado', () => {
    const calls: number[] = []
    const { container } = dom.mount(<Checkbox label="Selecionar" isChecked={false} onChange={() => calls.push(1)} />)
    const input = container.querySelector('input')!
    expect(input.checked).toBe(false)
    act(() => input.click())
    expect(calls).toHaveLength(1)
  })
})

describe('rótulos sem texto técnico', () => {
  const event = FIXTURE_WEBHOOK_EVENTS[1] as WebhookEvent

  it('tipo conhecido vira rótulo e o desconhecido vira o genérico', () => {
    const html = render(
      <WebhookEventRows
        events={[event, { ...event, id: 'x', type: 'weird_thing', providerEventType: 'weird.thing' }]}
        selectedIds={new Set()}
        canReprocess
        onToggleSelected={noop}
        onSelectAll={noop}
        onReprocess={noop}
      />,
    )
    expect(html).toContain('Pagamento recusado')
    expect(html).toContain('Aviso do provedor')
    expect(html).not.toMatch(/payment\.failed|weird/)
  })

  it('o id do provedor nunca aparece: nome do host, "manual" localizado ou genérico', () => {
    const html = render(<ChargeSummary charge={{ ...FIXTURE_APPROVED_CHARGE, provider: 'provedor-exemplo' }} />)
    expect(html).toContain('Provedor de pagamento')
    expect(html).not.toContain('provedor-exemplo')
    expect(render(<ChargeSummary charge={{ ...FIXTURE_APPROVED_CHARGE, provider: 'manual' }} />)).toContain(
      'Balcão (manual)',
    )
    const hosted = render(<ChargeSummary charge={{ ...FIXTURE_APPROVED_CHARGE, provider: 'mp' }} />, {
      labels: { provider: () => 'Mercado Pago' },
    })
    expect(hosted).toContain('Mercado Pago')
  })

  it('motivo montado do código e dos valores; texto cru do servidor nunca vai à tela', () => {
    let text!: ReturnType<typeof usePaymentsText>
    function Capture() {
      text = usePaymentsText()
      return null
    }
    render(<Capture />)
    const base = { lastError: 'stack: boom', lastErrorCode: null, currency: 'BRL' } as const
    expect(
      webhookReasonText(
        { ...base, lastErrorCode: 'AMOUNT_MISMATCH', expectedAmountCents: 5000, receivedAmountCents: 4000 },
        text,
      ),
    ).toMatch(/esperado R\$\s50,00, recebido R\$\s40,00/)
    expect(webhookReasonText({ ...base, lastErrorCode: 'AMOUNT_MISMATCH' }, text)).toBe(
      text.messages.webhookReasonGeneric,
    )
    expect(webhookReasonText({ ...base, lastErrorCode: 'CHARGE_NOT_FOUND' }, text)).toBe(
      text.messages.webhookReasonChargeNotFound,
    )
    expect(webhookReasonText(base, text)).toBe(text.messages.webhookReasonGeneric)
    expect(webhookReasonText({ ...base, lastError: null }, text)).toBe(text.messages.webhookNoReason)
    expect(webhookTypeLabel({ type: 'payment_approved', providerEventType: '' }, text.messages)).toBe(
      'Pagamento aprovado',
    )
  })
})

describe('aviso do estorno proposto', () => {
  it('a região viva existe antes da mensagem, para o leitor de tela anunciar', () => {
    const html = render(<RefundProposeForm chargeId="ch-1" currency="BRL" remainingCents={1000} onProposed={noop} />)
    expect(html).toContain('<div role="status"></div>')
  })
})

describe('estilos da revisão de telas', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8')

  it('o rolador da tabela contém o texto escondido (sem overflow da página)', () => {
    expect(css).toMatch(/\.apy-table-wrap \{\s*position: relative;/)
    expect(css).toMatch(/\.apy-root \{[^}]*position: relative;/)
  })

  it('texto de pílula e de aviso deriva dos tokens, sem hex', () => {
    expect(css).toMatch(/\.apy-pill \{[^}]*color: color-mix\(in srgb, var\(--apy-pill-color\) 75%/)
    expect(css).toContain('--apy-ink-warning: color-mix')
    expect(css).not.toMatch(/\.apy-pill[^{]*\{[^}]*#[0-9a-f]{3,6}/i)
  })

  it('botões de ação e segmentos têm espaço entre si; toque de 44px no celular', () => {
    expect(css).toMatch(/\.apy-form-actions \{\s*display: flex;[^}]*gap:/)
    expect(css).toMatch(/\.apy-segmented \{[^}]*gap: max\(4px/)
    expect(css).toMatch(/\.apy-checkbox \{\s*width: 2\.75rem;\s*height: 2\.75rem;/)
    expect(css).toMatch(/\.apy-search-input \{\s*min-height: 2\.75rem;/)
    expect(css).toMatch(/\.apy-link \{\s*min-height: 2\.75rem;/)
  })

  it('o código Pix quebra linha e aparece inteiro', () => {
    expect(css).toMatch(/\.apy-copy-value \{[^}]*word-break: break-all;/)
    expect(css).not.toMatch(/\.apy-copy-value \{[^}]*max-height/)
  })
})

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cliques de verdade (happy-dom): estorno, reenvio, cancelamento, resumo em massa e o diálogo de confirmação.
 */

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { act } from 'react'

import { pressKey, setupDom, wait, type DomHarness } from '../domHarness.test-helper'
import { createFakePaymentsApi } from '../fixtures/fakePaymentsApi'
import {
  FIXTURE_ACTOR,
  FIXTURE_APPROVED_CHARGE,
  FIXTURE_CHARGES,
  FIXTURE_OTHER_ACTOR,
  FIXTURE_REFUNDS,
} from '../fixtures/paymentFixtures'
import { PaymentsProvider } from '../providers/PaymentsProvider'
import type { PaymentsAdminApi } from '../providers/types'
import type { Charge } from '../types/payments.types'
import { ChargesTable } from './ChargesTable'
import { ReceiptButton } from './ReceiptButton'
import { RefundProposeForm } from './RefundProposeForm'
import { RefundRow } from './RefundRow'

let dom: DomHarness

beforeAll(async () => {
  dom = await setupDom()
})
afterAll(() => dom.teardown())

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

function click(element: Element): void {
  act(() => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
  })
}

function focus(element: HTMLElement): void {
  act(() => element.focus())
}

function buttonByText(container: ParentNode, text: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll('button')).find((button) => button.textContent?.trim() === text)
  if (!found) throw new Error(`botão "${text}" não encontrado`)
  return found
}

function buttonsByLabel(container: ParentNode, label: string): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll<HTMLButtonElement>(`button[aria-label="${label}"]`))
}

function setValue(container: ParentNode, selector: string, value: string, prototype: object): void {
  const element = container.querySelector<HTMLElement>(selector)!
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')!.set!
  act(() => {
    setter.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

function submit(container: ParentNode): void {
  act(() => {
    container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
}

const refund = (id: string) => FIXTURE_REFUNDS.find((item) => item.id === id)!
const charge = { id: FIXTURE_APPROVED_CHARGE.id, currency: 'BRL' }

function mountRefundRow(params: {
  readonly refundId: string
  readonly api: PaymentsAdminApi
  readonly actorId?: string
  readonly onChanged?: () => void
}) {
  return dom.mount(
    <PaymentsProvider adminApi={params.api} actorId={params.actorId ?? FIXTURE_OTHER_ACTOR}>
      <ul>
        <RefundRow charge={charge} refund={refund(params.refundId)} onChanged={params.onChanged ?? (() => undefined)} />
      </ul>
    </PaymentsProvider>,
  )
}

describe('estorno: cliques nas ações', () => {
  it.each([
    ['rf-2', 'Aprovar', 'approve:rf-2', FIXTURE_ACTOR],
    ['rf-3', 'Enviar ao provedor', 'send:rf-3', FIXTURE_ACTOR],
    ['rf-4', 'Tentar de novo', 'retry:rf-4', FIXTURE_ACTOR],
    ['rf-5', 'Conferir e reconciliar', 'reconcile:rf-5', FIXTURE_ACTOR],
  ] as const)('%s: "%s" chama a API com a cobrança e o estorno e avisa onChanged', async (id, label, call, actor) => {
    const api = createFakePaymentsApi()
    let changed = 0
    const { container, unmount } = mountRefundRow({
      refundId: id,
      api,
      actorId: id === 'rf-2' ? actor : FIXTURE_OTHER_ACTOR,
      onChanged: () => (changed += 1),
    })
    click(buttonByText(container, label))
    await wait(0)
    expect(api.calls).toEqual([call])
    expect(changed).toBe(1)
    expect(container.querySelector('[role="alert"]')).toBeNull()
    unmount()
  })

  it('quem propôs não aprova: o clique é ignorado e o botão avisa o motivo', async () => {
    const api = createFakePaymentsApi()
    const { container, unmount } = mountRefundRow({ refundId: 'rf-1', api, actorId: FIXTURE_ACTOR })
    const button = buttonByText(container, 'Aprovar')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    click(button)
    await wait(0)
    expect(api.calls).toEqual([])
    unmount()
  })

  it('o aria-describedby fica no próprio botão e aponta para a dica', () => {
    const { container, unmount } = mountRefundRow({
      refundId: 'rf-1',
      api: createFakePaymentsApi(),
      actorId: FIXTURE_ACTOR,
    })
    const button = buttonByText(container, 'Aprovar')
    const tipId = button.getAttribute('aria-describedby')
    expect(tipId).toBeTruthy()
    expect(container.querySelector(`#${tipId}`)?.getAttribute('role')).toBe('tooltip')
    expect(button.parentElement?.hasAttribute('aria-describedby')).toBe(false)
    unmount()
  })

  it('duplo clique com a chamada em andamento chama a API uma vez só (isBusy)', async () => {
    const base = createFakePaymentsApi()
    let sends = 0
    const api: PaymentsAdminApi = {
      ...base,
      sendRefund: async () => {
        sends += 1
        await new Promise((resolve) => setTimeout(resolve, 20))
      },
    }
    const { container, unmount } = mountRefundRow({ refundId: 'rf-3', api })
    const button = buttonByText(container, 'Enviar ao provedor')
    click(button)
    click(button)
    await wait(40)
    expect(sends).toBe(1)
    unmount()
  })

  it('PAYMENT_REFUND_SAME_ACTOR recusado pela API aparece em alerta e não avisa onChanged', async () => {
    const api: PaymentsAdminApi = {
      ...createFakePaymentsApi(),
      approveRefund: async () => {
        throw Object.assign(new Error('forbidden'), { code: 'PAYMENT_REFUND_SAME_ACTOR' })
      },
    }
    let changed = 0
    const { container, unmount } = mountRefundRow({
      refundId: 'rf-2',
      api,
      actorId: FIXTURE_ACTOR,
      onChanged: () => (changed += 1),
    })
    click(buttonByText(container, 'Aprovar'))
    await wait(0)
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('não pode aprová-lo')
    expect(changed).toBe(0)
    unmount()
  })

  it.each(['PAYMENT_CHARGE_INVALID_STATE', 'PAYMENT_REFUND_INVALID', 'PAYMENT_REFUND_CONFLICT'])(
    'estado desatualizado (%s) mostra o erro e recarrega com onChanged',
    async (code) => {
      const api: PaymentsAdminApi = {
        ...createFakePaymentsApi(),
        sendRefund: async () => {
          throw Object.assign(new Error(code), { code })
        },
      }
      let changed = 0
      const { container, unmount } = mountRefundRow({ refundId: 'rf-3', api, onChanged: () => (changed += 1) })
      click(buttonByText(container, 'Enviar ao provedor'))
      await wait(0)
      expect(container.querySelector('[role="alert"]')).not.toBeNull()
      expect(changed).toBe(1)
      unmount()
    },
  )
})

describe('comprovante: clique', () => {
  function mountReceipt(api: PaymentsAdminApi) {
    return dom.mount(
      <PaymentsProvider adminApi={api} actorId={FIXTURE_ACTOR}>
        <ReceiptButton chargeId="ch-4" />
      </PaymentsProvider>,
    )
  }

  function stubOpen(tab: { location: { href: string }; opener: unknown; closed?: boolean; close: () => void } | null) {
    const calls: unknown[][] = []
    const originalOpen = window.open
    window.open = ((...args: unknown[]) => {
      calls.push(args)
      return tab
    }) as unknown as typeof window.open
    return { calls, restore: () => (window.open = originalOpen) }
  }

  it('abre a aba dentro do clique, sem opener, e só depois aponta para a URL do host', async () => {
    const api = createFakePaymentsApi()
    const tab = { location: { href: '' }, opener: {} as unknown, close: () => undefined }
    const stub = stubOpen(tab)
    const { container, unmount } = mountReceipt(api)
    expect(api.calls).toEqual([])
    click(buttonByText(container, 'Ver comprovante'))
    expect(stub.calls).toEqual([['', '_blank']])
    await wait(0)
    stub.restore()
    expect(api.calls).toEqual(['receipt:ch-4'])
    expect(tab.opener).toBeNull()
    expect(tab.location.href).toBe('https://arquivos.exemplo/comprovante/ch-4?assinatura=abc')
    unmount()
  })

  it('aba fechada pelo usuário antes da URL: mostra o link em vez de navegar', async () => {
    const tab = { location: { href: '' }, opener: {} as unknown, closed: false, close: () => undefined }
    const stub = stubOpen(tab)
    const { container, unmount } = mountReceipt(createFakePaymentsApi())
    click(buttonByText(container, 'Ver comprovante'))
    tab.closed = true
    await wait(0)
    stub.restore()
    expect(tab.location.href).toBe('')
    expect(container.querySelector('a.apy-link')?.getAttribute('href')).toBe(
      'https://arquivos.exemplo/comprovante/ch-4?assinatura=abc',
    )
    unmount()
  })

  it('URL que não é http(s) vira erro e fecha a aba', async () => {
    let closed = 0
    const api: PaymentsAdminApi = { ...createFakePaymentsApi(), getReceiptUrl: async () => 'javascript:alert(1)' }
    const tab = { location: { href: '' }, opener: {} as unknown, close: () => (closed += 1) }
    const stub = stubOpen(tab)
    const { container, unmount } = mountReceipt(api)
    click(buttonByText(container, 'Ver comprovante'))
    await wait(0)
    stub.restore()
    expect(tab.location.href).toBe('')
    expect(closed).toBe(1)
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
    unmount()
  })

  it('popup bloqueado: mostra o link do comprovante sem referrer', async () => {
    const stub = stubOpen(null)
    const { container, unmount } = mountReceipt(createFakePaymentsApi())
    click(buttonByText(container, 'Ver comprovante'))
    await wait(0)
    stub.restore()
    const link = container.querySelector('a.apy-link')
    expect(link?.getAttribute('href')).toBe('https://arquivos.exemplo/comprovante/ch-4?assinatura=abc')
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer')
    unmount()
  })

  it('falha do host aparece em alerta sem texto cru', async () => {
    const api: PaymentsAdminApi = {
      ...createFakePaymentsApi(),
      getReceiptUrl: async () => {
        throw new Error('s3 SignatureDoesNotMatch')
      },
    }
    let closed = 0
    const stub = stubOpen({ location: { href: '' }, opener: {}, close: () => (closed += 1) })
    const { container, unmount } = mountReceipt(api)
    click(buttonByText(container, 'Ver comprovante'))
    await wait(0)
    stub.restore()
    expect(closed).toBe(1)
    const alert = container.querySelector('[role="alert"]')?.textContent ?? ''
    expect(alert).toContain('Não foi possível concluir')
    expect(alert).not.toContain('SignatureDoesNotMatch')
    unmount()
  })
})

describe('estorno: proposta', () => {
  function mountForm(api: PaymentsAdminApi, onProposed: () => void) {
    return dom.mount(
      <PaymentsProvider adminApi={api} actorId={FIXTURE_ACTOR}>
        <RefundProposeForm chargeId="ch-2" currency="BRL" remainingCents={5_000} onProposed={onProposed} />
      </PaymentsProvider>,
    )
  }

  it('envia valor, motivo e uma chave de idempotência; depois renova a chave', async () => {
    const received: { chargeId: string; input: Parameters<NonNullable<PaymentsAdminApi['proposeRefund']>>[1] }[] = []
    const api: PaymentsAdminApi = {
      ...createFakePaymentsApi(),
      proposeRefund: async (chargeId, input) => void received.push({ chargeId, input }),
    }
    let proposed = 0
    const { container, unmount } = mountForm(api, () => (proposed += 1))
    setValue(container, '#apy-refund-reason', 'Cliente desistiu', HTMLTextAreaElement.prototype)
    submit(container)
    await wait(0)
    setValue(container, '#apy-refund-reason', 'Outro motivo', HTMLTextAreaElement.prototype)
    submit(container)
    await wait(0)
    expect(proposed).toBe(2)
    expect(received).toHaveLength(2)
    expect(received[0]?.chargeId).toBe('ch-2')
    expect(received[0]?.input).toMatchObject({ amountCents: 5_000, reason: 'Cliente desistiu' })
    const [first, second] = received.map((item) => item.input.idempotencyKey)
    expect(first).toMatch(UUID_PATTERN)
    expect(second).toMatch(UUID_PATTERN)
    expect(first).not.toBe(second)
    unmount()
  })

  it('reenviar o formulário com a chamada em andamento não propõe duas vezes', async () => {
    let calls = 0
    const api: PaymentsAdminApi = {
      ...createFakePaymentsApi(),
      proposeRefund: async () => {
        calls += 1
        await new Promise((resolve) => setTimeout(resolve, 20))
      },
    }
    const { container, unmount } = mountForm(api, () => undefined)
    setValue(container, '#apy-refund-reason', 'Motivo', HTMLTextAreaElement.prototype)
    submit(container)
    submit(container)
    await wait(40)
    expect(calls).toBe(1)
    unmount()
  })

  it('falha da API mantém a mesma chave para a nova tentativa e mostra o alerta', async () => {
    const keys: string[] = []
    const api: PaymentsAdminApi = {
      ...createFakePaymentsApi(),
      proposeRefund: async (_chargeId, input) => {
        keys.push(input.idempotencyKey)
        throw Object.assign(new Error('x'), { code: 'PAYMENT_PROVIDER_UNAVAILABLE' })
      },
    }
    const { container, unmount } = mountForm(api, () => undefined)
    setValue(container, '#apy-refund-reason', 'Motivo', HTMLTextAreaElement.prototype)
    submit(container)
    await wait(0)
    submit(container)
    await wait(0)
    expect(keys).toHaveLength(2)
    expect(keys[0]).toBe(keys[1])
    expect(container.querySelector('[role="alert"]')).not.toBeNull()
    unmount()
  })
})

describe('lista: reenvio, resumo em massa e cancelamento', () => {
  const pending = (id: string): Charge => ({ ...FIXTURE_CHARGES[0]!, id, status: 'pending', kind: 'pix' })

  function mountTable(api: PaymentsAdminApi) {
    return dom.mount(
      <PaymentsProvider adminApi={api} actorId={FIXTURE_ACTOR}>
        <ChargesTable onOpen={() => undefined} />
      </PaymentsProvider>,
    )
  }

  it('reenviar uma cobrança: clique repetido durante a chamada reenvia uma vez só', async () => {
    let resends = 0
    let finishResend: () => void = () => undefined
    const api: PaymentsAdminApi = {
      ...createFakePaymentsApi({ charges: [pending('ch-a')] }),
      resendCharge: async () => {
        resends += 1
        await new Promise<void>((resolve) => (finishResend = resolve))
      },
    }
    const { container, unmount } = mountTable(api)
    await wait(0)
    const [button] = buttonsByLabel(container, 'Reenviar')
    click(button!)
    click(button!)
    await wait(0)
    expect(button!.getAttribute('aria-disabled')).toBe('true')
    finishResend()
    await wait(0)
    await wait(0)
    expect(resends).toBe(1)
    expect(container.textContent).toContain('Cobrança reenviada.')
    unmount()
  })

  it('reenvio em massa: resumo com o que falhou, item a item', async () => {
    const api = createFakePaymentsApi({
      charges: [pending('ch-a'), pending('ch-b'), pending('ch-c')],
      failingIds: ['ch-b'],
    })
    const { container, unmount } = mountTable(api)
    await wait(0)
    click(container.querySelector<HTMLInputElement>('input[aria-label="Selecionar todos desta página"]')!)
    click(buttonByText(container, 'Reenviar selecionadas'))
    await wait(0)
    await wait(0)
    expect(api.calls.filter((call) => call.startsWith('resend:')).sort()).toEqual([
      'resend:ch-a',
      'resend:ch-b',
      'resend:ch-c',
    ])
    const summary = container.querySelector('[aria-label="Resultado"]')!
    expect(summary.textContent).toContain('2 de 3 concluídos.')
    expect(summary.querySelectorAll('li')).toHaveLength(1)
    expect(summary.textContent).toContain('O provedor de pagamento não respondeu')
    unmount()
  })

  it('cancelar passa pelo diálogo: confirmar chama a API, manter não chama', async () => {
    const api = createFakePaymentsApi({ charges: [pending('ch-a')] })
    const { container, unmount } = mountTable(api)
    await wait(0)
    click(buttonsByLabel(container, 'Cancelar cobrança')[0]!)
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull()
    click(buttonByText(document.body, 'Manter'))
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(api.calls.filter((call) => call.startsWith('cancel:'))).toEqual([])

    click(buttonsByLabel(container, 'Cancelar cobrança')[0]!)
    const dialog = document.querySelector<HTMLElement>('[role="alertdialog"]')!
    click(buttonByText(dialog, 'Cancelar cobrança'))
    await wait(0)
    expect(api.calls.filter((call) => call.startsWith('cancel:'))).toEqual(['cancel:ch-a'])
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(container.textContent).toContain('Cobrança cancelada.')
    unmount()
  })

  it('Esc fecha o diálogo e o foco volta ao botão que abriu; Tab não sai do diálogo', async () => {
    const api = createFakePaymentsApi({ charges: [pending('ch-a')] })
    const { container, unmount } = mountTable(api)
    await wait(0)
    const opener = buttonsByLabel(container, 'Cancelar cobrança')[0]!
    focus(opener)
    click(opener)
    const dialog = document.querySelector<HTMLElement>('[role="alertdialog"]')!
    expect(dialog.getAttribute('aria-labelledby')).toBeTruthy()
    expect(document.activeElement).toBe(buttonByText(dialog, 'Manter'))

    focus(buttonByText(dialog, 'Cancelar cobrança'))
    pressKey(document.activeElement!, 'Tab')
    expect(document.activeElement).toBe(buttonByText(dialog, 'Manter'))

    pressKey(document.activeElement!, 'Escape')
    expect(document.querySelector('[role="alertdialog"]')).toBeNull()
    expect(document.activeElement).toBe(opener)
    expect(api.calls.filter((call) => call.startsWith('cancel:'))).toEqual([])
    unmount()
  })
})

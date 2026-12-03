/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Renderização no servidor (sem DOM): o que aparece por situação, o que some por ausência de
 * capacidade na API do host, textos trocados pelo host e acessibilidade básica.
 */

import { describe, expect, it } from 'bun:test'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { createFakePaymentsApi } from '../fixtures/fakePaymentsApi'
import {
  buildDetail,
  FIXTURE_ACTOR,
  FIXTURE_APPROVED_CHARGE,
  FIXTURE_CHARGES,
  FIXTURE_NOW,
  FIXTURE_OTHER_ACTOR,
  FIXTURE_PIX_CODE,
  FIXTURE_REFUNDS,
  FIXTURE_WEBHOOK_EVENTS,
} from '../fixtures/paymentFixtures'
import { PaymentsProvider, type PaymentsProviderProps } from '../providers/PaymentsProvider'
import type { PaymentsAdminApi } from '../providers/types'
import { CHARGE_STATUS_VALUES, type Charge, type Refund } from '../types/payments.types'
import { ChargeCards } from './ChargeCards'
import { ChargePaymentSection } from './ChargePaymentSection'
import { ChargeRowsTable } from './ChargeRowsTable'
import { ChargeSummary } from './ChargeSummary'
import { ChargesTable } from './ChargesTable'
import { Pagination } from './Pagination'
import { PayerPaymentCard } from './PayerPaymentCard'
import { ProviderConnectionForm } from './ProviderConnectionForm'
import { RefundRow } from './RefundRow'
import { RefundsSection } from './RefundsSection'
import { ChargeStatusPill } from './StatusPills'
import { WebhookEventRows } from './WebhookEventRows'

const api: PaymentsAdminApi = createFakePaymentsApi()
const NOW = () => new Date(FIXTURE_NOW)

const render = (node: ReactNode, props: Partial<PaymentsProviderProps> = {}) =>
  renderToStaticMarkup(
    <PaymentsProvider adminApi={api} actorId={FIXTURE_ACTOR} now={NOW} {...props}>
      {node}
    </PaymentsProvider>,
  )

const noop = () => undefined
const rowHandlers = { onOpen: noop, onResend: noop, onCancel: noop }

function chargeWith(overrides: Partial<Charge>): Charge {
  return { ...FIXTURE_APPROVED_CHARGE, ...overrides }
}

describe('pílulas de situação', () => {
  it('cada situação tem texto, cor própria e dica acessível', () => {
    const classes = new Set<string>()
    for (const status of CHARGE_STATUS_VALUES) {
      const html = render(<ChargeStatusPill status={status} />)
      classes.add(/apy-pill--(\w+)/.exec(html)?.[1] ?? '')
      expect(html).toContain('role="tooltip"')
      expect(html).toContain('aria-describedby')
      expect(html).toContain('tabindex="0"')
    }
    expect(classes.size).toBe(CHARGE_STATUS_VALUES.length)
    expect(render(<ChargeStatusPill status="approved" />)).toContain('Paga')
    expect(render(<ChargeStatusPill status="chargeback" />)).toContain('Contestada')
  })

  it('texto em inglês pelo locale e rótulo trocado pelo host', () => {
    expect(render(<ChargeStatusPill status="pending" />, { locale: 'en' })).toContain('Pending')
    expect(render(<ChargeStatusPill status="pending" />, { messages: { statusPending: 'Aguardando Pix' } })).toContain(
      'Aguardando Pix',
    )
  })
})

describe('lista: tabela e cartões', () => {
  const props = {
    charges: FIXTURE_CHARGES.slice(0, 6),
    selectedIds: new Set<string>(),
    isSelectable: true,
    state: { sort: 'amountCents' as const, order: 'asc' as const },
    onToggleSort: noop,
    onToggleSelected: noop,
    onSelectAll: noop,
    ...rowHandlers,
  }

  it('colunas ordenáveis anunciam a direção e a seleção tem rótulo', () => {
    const html = render(<ChargeRowsTable {...props} />)
    expect(html).toContain('aria-sort="ascending"')
    expect(html).toContain('aria-sort="none"')
    expect(html).toContain('aria-label="Selecionar todos desta página"')
    expect(html).toContain('aria-label="Selecionar order:1001"')
    expect(html).toContain('<th scope="col"')
  })

  it('moeda em reais, hora em 24 h e uma linha por situação', () => {
    const html = render(<ChargeRowsTable {...props} />, { timeZone: 'America/Sao_Paulo' })
    expect(html).toMatch(/R\$\s62,50/)
    expect(html).not.toMatch(/\b(AM|PM)\b/)
    for (const label of ['Pendente', 'Paga', 'Falhou', 'Pré-autorizada', 'Estornada', 'Contestada']) {
      expect(html).toContain(label)
    }
    expect(html).toContain('Sem vencimento')
  })

  it('rótulos do host trocam referência e finalidade', () => {
    const html = render(<ChargeRowsTable {...props} />, {
      labels: {
        reference: (reference) => `Pedido ${reference.split(':')[1]}`,
        purpose: (purpose) => (purpose === 'deposit' ? 'Sinal' : 'Saldo'),
      },
    })
    expect(html).toContain('Pedido 1001')
    expect(html).toContain('Sinal')
  })

  it('cartões do celular têm as mesmas informações da tabela', () => {
    const html = render(<ChargeCards {...props} />)
    for (const label of ['Finalidade', 'Forma', 'Valor', 'Vence em', 'Criada em']) expect(html).toContain(label)
    expect(html).toContain('apy-only-narrow')
    expect((html.match(/class="apy-card"/g) ?? []).length).toBe(6)
  })

  it('ação sem método na API não aparece; cancelar só para pendente ou pré-autorizada', () => {
    const readOnlyApi: PaymentsAdminApi = { listCharges: api.listCharges, getCharge: api.getCharge }
    const readOnly = render(<ChargeRowsTable {...props} />, { adminApi: readOnlyApi })
    expect(readOnly).toContain('Abrir detalhe')
    expect(readOnly).not.toContain('Reenviar')
    expect(readOnly).not.toContain('Cancelar cobrança')

    const full = render(<ChargeRowsTable {...props} charges={[chargeWith({ status: 'approved' })]} />)
    expect(full).not.toContain('Cancelar cobrança')
    const pending = render(<ChargeRowsTable {...props} charges={[chargeWith({ status: 'pending' })]} />)
    expect(pending).toContain('Cancelar cobrança')
    expect(pending).toContain('Reenviar')
  })

  it('a lista começa com busca rotulada e carregando', () => {
    const html = render(<ChargesTable onOpen={noop} />)
    expect(html).toContain('role="search"')
    expect(html).toMatch(/<label class="apy-label" for="apy-charges-search">Buscar<\/label>/)
    expect(html).toContain('aria-busy="true"')
    expect(html).toContain('aria-pressed="false"')
  })
})

describe('como pagar', () => {
  it('Pix: QR com texto alternativo, copia e cola e botão de copiar', () => {
    const html = render(
      <ChargePaymentSection
        charge={chargeWith({
          kind: 'pix',
          pix: { copyPaste: FIXTURE_PIX_CODE, qrCodeBase64: 'AAAA', ticketUrl: 'https://p.exemplo/1' },
        })}
      />,
    )
    expect(html).toContain('alt="QR Code do Pix"')
    expect(html).toContain('src="data:image/png;base64,AAAA"')
    expect(html).toContain(FIXTURE_PIX_CODE)
    expect(html).toContain('Copiar')
    expect(html).toContain('rel="noreferrer noopener"')
  })

  it('link de cartão e boleto: copiar e abrir', () => {
    const link = render(
      <ChargePaymentSection
        charge={chargeWith({ kind: 'payment_link', pix: null, paymentUrl: 'https://p.exemplo/l' })}
      />,
    )
    expect(link).toContain('href="https://p.exemplo/l"')
    const boleto = render(
      <ChargePaymentSection
        charge={chargeWith({
          kind: 'boleto',
          pix: null,
          boleto: { url: 'https://p.exemplo/b.pdf', identificationField: '23793.38128', barCode: '237919' },
        })}
      />,
    )
    expect(boleto).toContain('Linha digitável')
    expect(boleto).toContain('23793.38128')
    expect(boleto).toContain('Abrir PDF do boleto')
  })

  it('balcão: forma, quem registrou e nada de Pix', () => {
    const html = render(
      <ChargePaymentSection
        charge={chargeWith({
          kind: 'desk',
          pix: null,
          manualMethod: 'cash',
          recordedBy: FIXTURE_OTHER_ACTOR,
          hasReceipt: true,
        })}
      />,
      {
        labels: { actor: (id) => (id === FIXTURE_OTHER_ACTOR ? 'Bruno' : id) },
      },
    )
    expect(html).toContain('Dinheiro')
    expect(html).toContain('Registrado por Bruno')
    expect(html).toContain('Ver comprovante')
    expect(html).not.toContain('Pix copia e cola')
  })

  it('comprovante: botão com getReceiptUrl, só o aviso sem ele, nada sem comprovante', () => {
    const desk = chargeWith({ kind: 'desk', pix: null, manualMethod: 'cash', hasReceipt: true })
    expect(render(<ChargePaymentSection charge={desk} />)).toContain('Ver comprovante')
    const withoutMethod = render(<ChargePaymentSection charge={desk} />, {
      adminApi: { listCharges: api.listCharges, getCharge: api.getCharge },
    })
    expect(withoutMethod).not.toContain('Ver comprovante')
    expect(withoutMethod).toContain('Comprovante anexado')
    const noReceipt = render(<ChargePaymentSection charge={{ ...desk, hasReceipt: false }} />)
    expect(noReceipt).not.toContain('Ver comprovante')
    expect(noReceipt).not.toContain('Comprovante anexado')
  })

  it('o pagador sai mascarado', () => {
    const html = render(<ChargeSummary charge={chargeWith({})} />)
    expect(html).toContain('Maria S.')
    expect(html).toContain('m***@exemplo.com')
    expect(html).not.toContain('Maria da Silva')
    expect(html).not.toContain('maria.souza')
  })
})

describe('estornos', () => {
  const charge = { id: 'ch-2', currency: 'BRL' }
  const refund = (id: string) => FIXTURE_REFUNDS.find((item) => item.id === id)!
  const row = (id: string, props: Partial<PaymentsProviderProps> = {}) =>
    render(<RefundRow charge={charge} refund={refund(id)} onChanged={noop} />, props)

  it('aprovar fica desabilitado com explicação quando quem propôs é quem está logado', () => {
    const html = row('rf-1')
    expect(html).toContain('aria-disabled="true"')
    expect(html).toContain('quem propôs o estorno não pode aprová-lo')
  })

  it('outra pessoa pode aprovar', () => {
    const html = row('rf-2')
    expect(html).not.toContain('aria-disabled')
    expect(html).toContain('Aprovar')
  })

  it('sem saber quem está logado, não libera', () => {
    expect(row('rf-2', { actorId: '' })).toContain('aria-disabled="true"')
  })

  it('resultado desconhecido explica antes de reconciliar', () => {
    const html = row('rf-5')
    expect(html).toContain('Conferir e reconciliar')
    expect(html).toContain('repete a chamada com a mesma chave')
  })

  it('cada estado mostra só a sua ação', () => {
    expect(row('rf-3')).toContain('Enviar ao provedor')
    expect(row('rf-4')).toContain('Tentar de novo')
    expect(row('rf-4')).toContain('O provedor recusou o estorno')
    const sent = row('rf-6')
    for (const label of ['Aprovar', 'Enviar ao provedor', 'Tentar de novo', 'Conferir e reconciliar']) {
      expect(sent).not.toContain(label)
    }
  })

  it('erro do estorno mostra a mensagem do código, nunca texto cru', () => {
    expect(row('rf-5')).toContain('O provedor não confirmou o resultado')
    const unknownCode: Refund = { ...refund('rf-4'), lastErrorCode: 'CODIGO_QUE_NAO_EXISTE' }
    const html = render(<RefundRow charge={charge} refund={unknownCode} onChanged={noop} />)
    expect(html).toContain('Não foi possível concluir')
    expect(html).not.toContain('CODIGO_QUE_NAO_EXISTE')
  })

  it('erro do estorno em inglês', () => {
    expect(row('rf-4', { locale: 'en' })).toContain('The provider rejected the refund')
  })

  it('ação sem método na API não vira botão', () => {
    const html = row('rf-3', { adminApi: { listCharges: api.listCharges, getCharge: api.getCharge } })
    expect(html).not.toContain('Enviar ao provedor')
  })

  it('formulário de proposta só em cobrança paga e com saldo, mostrando o teto', () => {
    const paid = render(
      <RefundsSection charge={buildDetail(FIXTURE_APPROVED_CHARGE, FIXTURE_REFUNDS)} onChanged={noop} />,
    )
    expect(paid).toContain('Propor estorno')
    expect(paid).toMatch(/Ainda pode devolver R\$\s140,00/)
    const pending = render(<RefundsSection charge={buildDetail(chargeWith({ status: 'pending' }))} onChanged={noop} />)
    expect(pending).not.toContain('apy-refund-amount')
    expect(pending).toContain('Só cobrança paga pode ter estorno')
    const exhausted = render(
      <RefundsSection
        charge={buildDetail({ ...FIXTURE_APPROVED_CHARGE, amountCents: 1000 }, FIXTURE_REFUNDS)}
        onChanged={noop}
      />,
    )
    expect(exhausted).toContain('Todo o valor já foi devolvido')
  })
})

describe('cartão de quem paga', () => {
  const pix = { copyPaste: FIXTURE_PIX_CODE, qrCodeBase64: 'AAAA', ticketUrl: null }
  const inOneHour = new Date(Date.parse(FIXTURE_NOW) + 3_600_000).toISOString()

  it('pendente: valor, prazo, Pix, cartão e boleto', () => {
    const html = render(
      <PayerPaymentCard
        amountCents={5000}
        status="pending"
        expiresAt={inOneHour}
        pix={pix}
        paymentUrl="https://p.exemplo/l"
        boleto={{ url: 'https://p.exemplo/b.pdf', identificationField: '23793.38128', barCode: null }}
      />,
    )
    expect(html).toMatch(/R\$\s50,00/)
    expect(html).toContain('role="timer"')
    expect(html).toContain('01:00:00')
    expect(html).toContain('alt="QR Code do Pix"')
    expect(html).toContain('Copiar código Pix')
    expect(html).toContain('Pagar com cartão')
    expect(html).toContain('Copiar linha digitável')
    expect(html).toContain('Baixar o boleto (PDF)')
    expect(html).toContain('role="status"')
    expect(html).toContain('Aguardando o pagamento')
  })

  it('pendente com prazo no passado já aparece como vencido, sem meios de pagar', () => {
    const html = render(
      <PayerPaymentCard
        amountCents={5000}
        status="pending"
        expiresAt="2026-12-01T00:00:00.000Z"
        pix={pix}
        paymentUrl="https://p.exemplo/l"
      />,
    )
    expect(html).toContain('Este pagamento venceu')
    expect(html).not.toContain('role="timer"')
    expect(html).not.toContain('Pagar com cartão')
    expect(html).not.toContain(FIXTURE_PIX_CODE)
  })

  it('pago: confirmação, sem meios de pagar', () => {
    const html = render(<PayerPaymentCard amountCents={5000} status="approved" expiresAt={null} pix={pix} />)
    expect(html).toContain('Pagamento confirmado')
    expect(html).not.toContain('Copiar código Pix')
    expect(html).toContain('apy-payer--approved')
  })

  it('não mostra dado do pagador e tem título acessível', () => {
    const html = render(<PayerPaymentCard amountCents={5000} status="pending" expiresAt={inOneHour} pix={pix} />)
    expect(html).toContain('aria-labelledby="apy-payer-title"')
    expect(html).not.toMatch(/@exemplo|Maria/)
  })
})

describe('avisos do provedor', () => {
  const props = {
    events: FIXTURE_WEBHOOK_EVENTS,
    selectedIds: new Set<string>(),
    canReprocess: true,
    onToggleSelected: noop,
    onSelectAll: noop,
    onReprocess: noop,
  }

  it('motivo à vista, situação em pílula e reprocesso por item', () => {
    const html = render(<WebhookEventRows {...props} />)
    expect(html).toContain('Valor divergente: esperado R$')
    expect(html).not.toContain('valor divergente: esperado 5000')
    expect(html).toContain('Sem motivo registrado.')
    expect(html).toContain('Sem cobrança')
    expect(html).toContain('aria-label="Reprocessar"')
    expect(html).toContain('aria-label="Selecionar todos desta página"')
  })

  it('sem método de reprocesso, sem seleção nem botão', () => {
    const html = render(<WebhookEventRows {...props} canReprocess={false} />)
    expect(html).not.toContain('aria-label="Reprocessar"')
    expect(html).not.toContain('type="checkbox"')
  })
})

describe('conexão do provedor', () => {
  const fields = [
    { key: 'label', label: 'Nome da conta', isRequired: true },
    { key: 'token', label: 'Chave de acesso', isSecret: true, isRequired: true, isConfigured: true },
    { key: 'secret', label: 'Segredo', isSecret: true, isRequired: true },
  ]

  it('campo secreto é senha, nunca volta preenchido e mostra "Configurado"', () => {
    const html = render(
      <ProviderConnectionForm
        providerName="Provedor"
        isConnected
        fields={fields}
        initialValues={{ label: 'Conta A', token: 'sk_live_segredo' }}
        onSave={async () => undefined}
      />,
    )
    expect(html).toContain('Conectar Provedor')
    expect(html.match(/type="password"/g)?.length).toBe(2)
    expect(html).toContain('Configurado')
    expect(html).toContain('Já configurado')
    expect(html).toContain('Deixe em branco para manter o valor atual.')
    expect(html).not.toContain('sk_live_segredo')
    expect(html).toContain('value="Conta A"')
    expect(html).toContain('Conectado')
  })

  it('testar conexão só aparece quando o host oferece', () => {
    const without = render(<ProviderConnectionForm providerName="P" fields={fields} onSave={async () => undefined} />)
    expect(without).not.toContain('Testar conexão')
    const withTest = render(
      <ProviderConnectionForm
        providerName="P"
        fields={fields}
        onSave={async () => undefined}
        onTest={async () => ({ isOk: true })}
      />,
    )
    expect(withTest).toContain('Testar conexão')
    expect(withTest).toContain('Não conectado')
  })
})

describe('paginação e provider', () => {
  it('página atual marcada e desabilitada', () => {
    const html = render(
      <Pagination id="t" page={2} totalPages={5} pageSize={20} onPageChange={noop} onPageSizeChange={noop} />,
    )
    expect(html).toContain('aria-current="page"')
    expect(html).toContain('aria-label="Próxima página"')
    expect(html).toContain('Itens por página')
  })

  it('componente fora do provider falha com mensagem clara', () => {
    expect(() => renderToStaticMarkup(<ChargeStatusPill status="pending" />)).toThrow('PaymentsProvider')
  })
})

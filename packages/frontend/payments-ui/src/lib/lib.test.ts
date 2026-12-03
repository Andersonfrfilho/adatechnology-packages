/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import {
  buildDetail,
  FIXTURE_ACTOR,
  FIXTURE_APPROVED_CHARGE,
  FIXTURE_OTHER_ACTOR,
  FIXTURE_REFUNDS,
} from '../fixtures/paymentFixtures'
import en from '../locales/en.json'
import ptBR from '../locales/pt-BR.json'
import { resolvePaymentsMessages, interpolate } from '../locales'
import { describeError, readErrorCode } from './apiError'
import { BULK_CONCURRENCY, runBulk } from './bulk'
import { buildTimeline } from './chargeTimeline'
import { formatRemaining, remainingUntil } from './countdown'
import { formatCents, formatCentsInput, formatDateTime, parseCentsInput } from './format'
import { maskPayerEmail, maskPayerName } from './payer'
import { buildPageItems } from './pagination'
import {
  canProposeRefund,
  refundActionSet,
  refundApproval,
  remainingRefundableCents,
  validateRefundAmount,
} from './refunds'

describe('estorno: teto e duas mãos', () => {
  const charge = { amountCents: 20_000 }

  it('o que está proposto, aprovado, enviado ou sem resposta ocupa o valor; falhou libera', () => {
    // 2000 + 1000 + 1500 + 800 + 700 ocupam; 500 (failed) não ocupa.
    expect(remainingRefundableCents(charge, FIXTURE_REFUNDS)).toBe(20_000 - 6_000)
    expect(remainingRefundableCents(charge, [])).toBe(20_000)
  })

  it('nunca devolve teto negativo', () => {
    expect(remainingRefundableCents({ amountCents: 100 }, FIXTURE_REFUNDS)).toBe(0)
  })

  it('valida o valor contra o teto', () => {
    expect(validateRefundAmount(null, 1000)).toBe('required')
    expect(validateRefundAmount(0, 1000)).toBe('required')
    expect(validateRefundAmount(1001, 1000)).toBe('tooHigh')
    expect(validateRefundAmount(1000, 1000)).toBeUndefined()
    expect(validateRefundAmount(1, 1000)).toBeUndefined()
  })

  it('só cobrança paga com saldo recebe proposta', () => {
    expect(canProposeRefund({ status: 'approved' }, 1)).toBe(true)
    expect(canProposeRefund({ status: 'approved' }, 0)).toBe(false)
    expect(canProposeRefund({ status: 'pending' }, 1000)).toBe(false)
    expect(canProposeRefund({ status: 'refunded' }, 1000)).toBe(false)
  })

  it('quem propôs não aprova; sem saber quem está logado, bloqueia', () => {
    expect(refundApproval({ proposedBy: FIXTURE_ACTOR }, FIXTURE_ACTOR)).toEqual({
      isAllowed: false,
      blockedBy: 'sameActor',
    })
    expect(refundApproval({ proposedBy: FIXTURE_OTHER_ACTOR }, FIXTURE_ACTOR)).toEqual({ isAllowed: true })
    expect(refundApproval({ proposedBy: FIXTURE_ACTOR }, undefined)).toEqual({
      isAllowed: false,
      blockedBy: 'unknownActor',
    })
  })

  it('cada estado oferece só a sua ação', () => {
    expect(refundActionSet({ status: 'proposed' })).toEqual({
      canApprove: true,
      canSend: false,
      canRetry: false,
      canReconcile: false,
    })
    expect(refundActionSet({ status: 'approved' }).canSend).toBe(true)
    expect(refundActionSet({ status: 'failed' }).canRetry).toBe(true)
    expect(refundActionSet({ status: 'outcome_unknown' }).canReconcile).toBe(true)
    expect(refundActionSet({ status: 'sent' })).toEqual({
      canApprove: false,
      canSend: false,
      canRetry: false,
      canReconcile: false,
    })
  })
})

describe('ação em massa', () => {
  it('um item que falha não derruba os outros e o resumo diz qual e por quê', async () => {
    const summary = await runBulk({
      ids: ['a', 'b', 'c'],
      labelOf: (id) => `item ${id}`,
      action: async (id) => {
        if (id === 'b') throw Object.assign(new Error('x'), { code: 'PAYMENT_PROVIDER_UNAVAILABLE' })
      },
      describeError: (error) => describeError(resolvePaymentsMessages('pt-BR'), error),
    })
    expect(summary.succeededCount).toBe(2)
    expect(summary.failedCount).toBe(1)
    expect(summary.items.map((item) => item.isOk)).toEqual([true, false, true])
    expect(summary.items[1]?.label).toBe('item b')
    expect(summary.items[1]?.message).toContain('provedor de pagamento não respondeu')
  })

  it('lista vazia é um resumo vazio, sem erro', async () => {
    const summary = await runBulk({ ids: [], labelOf: String, action: async () => undefined, describeError: String })
    expect(summary).toEqual({ items: [], succeededCount: 0, failedCount: 0 })
  })

  it('nunca roda mais ações ao mesmo tempo que o limite e mantém a ordem do resumo', async () => {
    let running = 0
    let peak = 0
    const ids = Array.from({ length: 23 }, (_, index) => `c${index}`)
    const summary = await runBulk({
      ids,
      labelOf: String,
      action: async () => {
        running += 1
        peak = Math.max(peak, running)
        await new Promise((resolve) => setTimeout(resolve, 2))
        running -= 1
      },
      describeError: String,
    })
    expect(peak).toBe(BULK_CONCURRENCY)
    expect(summary.items.map((item) => item.id)).toEqual(ids)
    expect(summary.succeededCount).toBe(23)
  })
})

describe('erros da API', () => {
  it('lê o código direto no erro ou em body.error', () => {
    expect(readErrorCode({ code: 'PAYMENT_X' })).toBe('PAYMENT_X')
    expect(readErrorCode({ body: { error: { code: 'PAYMENT_Y' } } })).toBe('PAYMENT_Y')
    expect(readErrorCode('falhou')).toBeUndefined()
  })

  it('código desconhecido vira a mensagem genérica, nunca o texto do servidor', () => {
    const messages = resolvePaymentsMessages('pt-BR')
    expect(describeError(messages, { code: 'PAYMENT_DESCONHECIDO', message: 'stack interna' })).toBe(
      messages.errorGeneric,
    )
    expect(describeError(messages, { code: 'PAYMENT_REFUND_SAME_ACTOR' })).toBe(
      messages.error_PAYMENT_REFUND_SAME_ACTOR,
    )
  })
})

describe('formatação', () => {
  it('moeda em reais a partir de centavos', () => {
    expect(formatCents(123_456, 'pt-BR').replace(/\s/g, ' ')).toBe('R$ 1.234,56')
    expect(formatCents(5, 'pt-BR').replace(/\s/g, ' ')).toBe('R$ 0,05')
  })

  it('hora em 24 h, no fuso da empresa', () => {
    const text = formatDateTime('2026-12-02T20:30:00.000Z', 'pt-BR', 'America/Sao_Paulo')
    expect(text).toContain('17:30')
    expect(text).not.toMatch(/AM|PM/i)
    expect(formatDateTime('2026-12-02T20:30:00.000Z', 'en', 'UTC')).not.toMatch(/AM|PM/i)
    expect(formatDateTime(null, 'pt-BR')).toBe('')
  })

  it('máscara de moeda: os dígitos são centavos', () => {
    expect(parseCentsInput('2500')).toBe(2500)
    expect(parseCentsInput('R$ 25,00')).toBe(2500)
    expect(parseCentsInput('abc')).toBeNull()
    expect(formatCentsInput(2500)).toBe('25,00')
    expect(formatCentsInput(123_456)).toBe('1.234,56')
    expect(formatCentsInput(7)).toBe('0,07')
    expect(formatCentsInput(null)).toBe('')
  })
})

describe('pagador mascarado', () => {
  it('nome com sobrenome e e-mail', () => {
    expect(maskPayerName('Maria da Silva Souza')).toBe('Maria S.')
    expect(maskPayerName('Maria')).toBe('Maria')
    expect(maskPayerName(null)).toBe('')
    expect(maskPayerEmail('maria.souza@exemplo.com')).toBe('m***@exemplo.com')
    expect(maskPayerEmail('sem-arroba')).toBe('')
  })
})

describe('prazo do pagamento', () => {
  const now = new Date('2026-12-02T15:00:00.000Z')

  it('contagem regressiva e expiração', () => {
    const remaining = remainingUntil('2026-12-02T16:14:05.000Z', now)
    expect(remaining).toMatchObject({ hours: 1, minutes: 14, seconds: 5, days: 0, isExpired: false })
    expect(formatRemaining(remaining, 'd')).toBe('01:14:05')
    expect(remainingUntil('2026-12-02T14:59:59.000Z', now).isExpired).toBe(true)
    expect(remainingUntil('2026-12-02T15:00:00.000Z', now).isExpired).toBe(true)
  })

  it('acima de um dia mostra os dias', () => {
    expect(formatRemaining(remainingUntil('2026-12-04T17:00:09.000Z', now), 'd')).toBe('2 d 02:00:09')
  })
})

describe('histórico', () => {
  it('sem histórico do host, usa criação e última mudança; pendente tem uma só passagem', () => {
    const paid = buildTimeline(buildDetail(FIXTURE_APPROVED_CHARGE))
    expect(paid.map((entry) => entry.status)).toEqual(['pending', 'approved'])
    const pending = buildTimeline(buildDetail({ ...FIXTURE_APPROVED_CHARGE, status: 'pending' }))
    expect(pending.map((entry) => entry.status)).toEqual(['pending'])
  })

  it('histórico do host manda e sai em ordem de data', () => {
    const detail = {
      ...buildDetail(FIXTURE_APPROVED_CHARGE),
      timeline: [
        { status: 'approved' as const, at: '2026-12-02T10:00:00.000Z' },
        { status: 'pending' as const, at: '2026-12-01T10:00:00.000Z' },
      ],
    }
    expect(buildTimeline(detail).map((entry) => entry.status)).toEqual(['pending', 'approved'])
  })
})

describe('textos', () => {
  it('pt-BR e en têm exatamente as mesmas chaves', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ptBR).sort())
  })

  it('nenhum texto vazio e as chaves de interpolação batem entre os idiomas', () => {
    const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort()
    for (const key of Object.keys(ptBR) as (keyof typeof ptBR)[]) {
      expect(ptBR[key].length).toBeGreaterThan(0)
      expect(placeholders(en[key])).toEqual(placeholders(ptBR[key]))
    }
  })

  it('interpola e deixa chave sem valor à vista', () => {
    expect(interpolate('{done} de {total}', { done: 2, total: 3 })).toBe('2 de 3')
    expect(interpolate('Olá {nome}', {})).toBe('Olá {nome}')
  })
})

describe('paginação', () => {
  it('janela com reticências', () => {
    expect(buildPageItems({ current: 1, total: 1 })).toEqual([{ kind: 'page', page: 1 }])
    const items = buildPageItems({ current: 10, total: 40 })
    expect(items.some((item) => item.kind === 'gap')).toBe(true)
    expect(items.filter((item) => item.kind === 'page').length).toBeLessThanOrEqual(7)
  })
})

describe('chave de idempotência', () => {
  it('sem randomUUID (host sem HTTPS) gera UUID v4 diferente a cada chamada', async () => {
    const { createIdempotencyKey } = await import('./refunds')
    const original = crypto.randomUUID
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    try {
      const first = createIdempotencyKey()
      const second = createIdempotencyKey()
      expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
      expect(second).not.toBe(first)
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true })
    }
  })
})

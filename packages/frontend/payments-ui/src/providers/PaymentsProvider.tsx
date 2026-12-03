/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { createContext, useContext, useMemo, type ReactNode } from 'react'

import {
  DEFAULT_PAYMENTS_LOCALE,
  interpolate,
  resolvePaymentsMessages,
  type PaymentsLocale,
  type PaymentsMessages,
} from '../locales'
import { webhookReasonText, webhookTypeLabel } from '../lib/webhookLabels'
import { MANUAL_PROVIDER_ID, type WebhookEvent } from '../types/payments.types'
import type { PaymentsAdminApi, PaymentsLabels, RenderSelect } from './types'

type PaymentsContextValue = {
  readonly adminApi?: PaymentsAdminApi
  readonly actorId?: string
  readonly labels: PaymentsLabels
  readonly locale: PaymentsLocale
  readonly messages: PaymentsMessages
  readonly timeZone?: string
  readonly renderSelect?: RenderSelect
  readonly now: () => Date
}

const PaymentsContext = createContext<PaymentsContextValue | null>(null)

export type PaymentsProviderProps = {
  /** Painel: lista, detalhe, estornos, balcão, avisos. */
  readonly adminApi?: PaymentsAdminApi
  /** Quem está logado. Sem isto a aprovação de estorno fica bloqueada (a tela não sabe se é a mesma pessoa). */
  readonly actorId?: string
  /** Rótulos do host para referência, finalidade e pessoa (textos opacos para o pacote). */
  readonly labels?: PaymentsLabels
  readonly locale?: PaymentsLocale
  /** Slot de rótulos: troca textos pontuais sem trocar o locale. */
  readonly messages?: Partial<PaymentsMessages>
  /** Fuso IANA da empresa. Ausente: fuso do navegador. */
  readonly timeZone?: string
  readonly renderSelect?: RenderSelect
  /** Relógio injetável (testes e prévia). Padrão: `new Date()`. */
  readonly now?: () => Date
  readonly children: ReactNode
}

const systemNow = (): Date => new Date()
const NO_LABELS: PaymentsLabels = {}

export function PaymentsProvider({
  adminApi,
  actorId,
  labels = NO_LABELS,
  locale = DEFAULT_PAYMENTS_LOCALE,
  messages,
  timeZone,
  renderSelect,
  now = systemNow,
  children,
}: PaymentsProviderProps) {
  const value = useMemo<PaymentsContextValue>(
    () => ({
      ...(adminApi ? { adminApi } : {}),
      ...(actorId ? { actorId } : {}),
      ...(timeZone ? { timeZone } : {}),
      ...(renderSelect ? { renderSelect } : {}),
      labels,
      locale,
      now,
      messages: { ...resolvePaymentsMessages(locale), ...messages },
    }),
    [adminApi, actorId, labels, locale, messages, timeZone, renderSelect, now],
  )
  return <PaymentsContext.Provider value={value}>{children}</PaymentsContext.Provider>
}

export function usePaymentsContext(): PaymentsContextValue {
  const value = useContext(PaymentsContext)
  if (!value) throw new Error('payments-ui: componente usado fora de <PaymentsProvider>')
  return value
}

export function usePaymentsAdminApi(): PaymentsAdminApi {
  const { adminApi } = usePaymentsContext()
  if (!adminApi) throw new Error('payments-ui: <PaymentsProvider adminApi> é obrigatório no painel')
  return adminApi
}

export type PaymentsText = {
  readonly messages: PaymentsMessages
  readonly locale: PaymentsLocale
  readonly timeZone: string | undefined
  readonly format: (key: keyof PaymentsMessages, values: Readonly<Record<string, string | number>>) => string
  readonly labelReference: (reference: string) => string
  readonly labelPurpose: (purpose: string) => string
  readonly labelActor: (actorId: string) => string
  readonly labelProvider: (providerId: string) => string
  readonly labelWebhookType: (event: Pick<WebhookEvent, 'type' | 'providerEventType'>) => string
  readonly labelWebhookReason: (event: WebhookEvent) => string
}

export function usePaymentsText(): PaymentsText {
  const { messages, locale, timeZone, labels } = usePaymentsContext()
  return useMemo(() => {
    const base = {
      messages,
      locale,
      timeZone,
      format: (key: keyof PaymentsMessages, values: Readonly<Record<string, string | number>>) =>
        interpolate(messages[key], values),
      labelReference: (reference: string) => labels.reference?.(reference) ?? reference,
      labelPurpose: (purpose: string) => labels.purpose?.(purpose) ?? purpose,
      labelActor: (actorId: string) => labels.actor?.(actorId) ?? actorId,
      labelProvider: (providerId: string) =>
        labels.provider?.(providerId) ??
        (providerId === MANUAL_PROVIDER_ID ? messages.providerManual : messages.providerGeneric),
    }
    return {
      ...base,
      labelWebhookType: (event) => labels.webhookType?.(event.providerEventType) ?? webhookTypeLabel(event, messages),
      labelWebhookReason: (event) => labels.webhookReason?.(event) ?? webhookReasonText(event, base),
    }
  }, [messages, locale, timeZone, labels])
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * O pacote não faz `fetch` e não decide quem pode o quê: o host implementa esta interface (sobre as
 * rotas de leitura do `payment-module` e sobre os casos de uso que ele chama depois da própria
 * checagem de permissão) e injeta no `PaymentsProvider`. Método ausente = botão ausente na tela.
 */

import type { ReactNode } from 'react'

import type {
  Charge,
  ChargeDetailData,
  ChargeKind,
  ChargeSortKey,
  ChargeStatus,
  ExportFormat,
  ExportScope,
  ManualChargeMethod,
  Paginated,
  SortOrder,
  WebhookEvent,
  WebhookEventStatus,
} from '../types/payments.types'

export type ListChargesParams = {
  readonly page: number
  readonly pageSize: number
  readonly search?: string
  /** Seleção múltipla. */
  readonly statuses?: readonly ChargeStatus[]
  readonly kinds?: readonly ChargeKind[]
  /** Só as cobranças desta referência do host (a tela da reserva, do pedido). */
  readonly reference?: string
  readonly sort?: ChargeSortKey
  readonly order?: SortOrder
}

export type ListWebhookEventsParams = {
  readonly page: number
  readonly pageSize: number
  readonly search?: string
  readonly statuses?: readonly WebhookEventStatus[]
}

export type ExportChargesRequest = {
  readonly scope: ExportScope
  readonly format: ExportFormat
  /** Os mesmos filtros da tela (busca, situação, forma, ordem), sem página. */
  readonly filters: Omit<ListChargesParams, 'page' | 'pageSize'>
  /** Em "esta página": as linhas na tela. Em "todos do filtro": vazio, o host gera no servidor. */
  readonly charges: readonly Charge[]
}

export type RecordDeskChargeInput = {
  readonly reference: string
  readonly purpose: string
  readonly amountCents: number
  readonly method: ManualChargeMethod
  /** Chave do comprovante no bucket do host (de `uploadReceipt`). */
  readonly receiptObjectKey?: string
}

export type ProposeRefundInput = {
  readonly amountCents: number
  readonly reason: string
  /** Uma por tentativa de proposta: repetir o envio (duplo clique, rede) não cria dois estornos. */
  readonly idempotencyKey: string
}

export type PaymentsAdminApi = {
  listCharges(params: ListChargesParams): Promise<Paginated<Charge>>
  getCharge(id: string): Promise<ChargeDetailData>
  /** Ausente: sem "Reenviar" (nem em massa). */
  resendCharge?(id: string): Promise<void>
  /** Ausente: sem "Cancelar cobrança". */
  cancelCharge?(id: string): Promise<void>
  /** Ausente: sem "Propor estorno". */
  proposeRefund?(chargeId: string, input: ProposeRefundInput): Promise<void>
  approveRefund?(chargeId: string, refundId: string): Promise<void>
  sendRefund?(chargeId: string, refundId: string): Promise<void>
  retryRefund?(chargeId: string, refundId: string): Promise<void>
  reconcileRefund?(chargeId: string, refundId: string): Promise<void>
  /** Ausente: sem o formulário de balcão. */
  recordDeskCharge?(input: RecordDeskChargeInput): Promise<void>
  /** URL assinada de vida curta do comprovante do balcão (bucket privado do host). Ausente: sem o botão "Ver comprovante". */
  getReceiptUrl?(chargeId: string): Promise<string>
  /** Sobe o comprovante para o bucket do host. Ausente: balcão sem anexo. */
  uploadReceipt?(file: File): Promise<{ readonly objectKey: string }>
  /** O host gera e baixa o arquivo. Ausente: sem "Exportar". */
  exportCharges?(request: ExportChargesRequest): Promise<void>
  /** Ausente: sem o painel de avisos. */
  listWebhookEvents?(params: ListWebhookEventsParams): Promise<Paginated<WebhookEvent>>
  reprocessWebhookEvent?(id: string): Promise<void>
}

export type PaymentsLabels = {
  /** "reservation:123" → "Reserva 123". Padrão: o texto como veio. */
  readonly reference?: (reference: string) => string
  /** "deposit" → "Sinal". Padrão: o texto como veio. */
  readonly purpose?: (purpose: string) => string
  /** "mercado-pago" → "Mercado Pago". Padrão: "Balcão (manual)" para `manual`, senão "Provedor de pagamento" (o id nunca vai à tela). */
  readonly provider?: (providerId: string) => string
  /** Id de quem propôs/aprovou → nome. Padrão: o id como veio. */
  readonly actor?: (actorId: string) => string
  /** Tipo do aviso do provedor → rótulo já localizado. `undefined` cai no rótulo do pacote. */
  readonly webhookType?: (providerEventType: string) => string | undefined
  /** Motivo do aviso → texto já localizado. `undefined` cai no motivo montado de `lastErrorCode`. */
  readonly webhookReason?: (event: WebhookEvent) => string | undefined
}

export type SelectOption = { readonly id: string; readonly label: string }

export type SelectInputProps = {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly options: readonly SelectOption[]
  readonly onChange: (value: string) => void
}

/** Troca o menu de seleção do pacote pelo do design system do host. */
export type RenderSelect = (props: SelectInputProps) => ReactNode

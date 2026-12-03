/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export { PaymentsProvider, usePaymentsAdminApi, usePaymentsText } from './providers/PaymentsProvider'
export type { PaymentsProviderProps, PaymentsText } from './providers/PaymentsProvider'
export type {
  PaymentsAdminApi,
  PaymentsLabels,
  ListChargesParams,
  ListWebhookEventsParams,
  ExportChargesRequest,
  RecordDeskChargeInput,
  SelectOption,
  SelectInputProps,
  RenderSelect,
} from './providers/types'

export * from './types/payments.types'

// Telas compostas (padrão de consumo).
export { ChargesTable } from './components/ChargesTable'
export type { ChargesTableProps } from './components/ChargesTable'
export { ChargeDetail } from './components/ChargeDetail'
export type { ChargeDetailProps } from './components/ChargeDetail'
export { WebhookEventsPanel } from './components/WebhookEventsPanel'
export type { WebhookEventsPanelProps } from './components/WebhookEventsPanel'
export { PayerPaymentCard } from './components/PayerPaymentCard'
export type { PayerPaymentCardProps, PayerPaymentStatus } from './components/PayerPaymentCard'
export { ProviderConnectionForm } from './components/ProviderConnectionForm'
export type {
  ProviderConnectionFormProps,
  ProviderFieldConfig,
  ProviderConnectionTestResult,
} from './components/ProviderConnectionForm'

// Peças, para quem precisa montar diferente (exceção justificada).
export { DeskRecordForm } from './components/DeskRecordForm'
export type { DeskRecordFormProps } from './components/DeskRecordForm'
export { RefundsSection } from './components/RefundsSection'
export { ChargeStatusPill, RefundStatusPill, WebhookStatusPill } from './components/StatusPills'
export { Pill, PILL_TONE } from './components/Pill'
export type { PillProps, PillTone } from './components/Pill'
export { Tooltip } from './components/Tooltip'
export type { TooltipProps } from './components/Tooltip'
export { CopyField } from './components/CopyField'
export type { CopyFieldProps } from './components/CopyField'
export { BulkResultPanel } from './components/BulkResultPanel'
export { Pagination } from './components/Pagination'
export type { PaginationProps } from './components/Pagination'
export { ConfirmDialog } from './components/ConfirmDialog'
export type { ConfirmDialogProps } from './components/ConfirmDialog'
export { ListToolbar } from './components/ListToolbar'
export type { ListToolbarProps } from './components/ListToolbar'
export { ExportMenu } from './components/ExportMenu'
export type { ExportMenuProps } from './components/ExportMenu'
export { SelectField } from './components/SelectField'

// Camada headless.
export { useChargeList } from './hooks/useChargeList'
export type { ChargeListController } from './hooks/useChargeList'
export { useWebhookEventList } from './hooks/useWebhookEventList'
export type { WebhookEventListController } from './hooks/useWebhookEventList'
export { useBulkRun } from './hooks/useBulkRun'
export type { BulkRunController } from './hooks/useBulkRun'
export { useCopyToClipboard } from './hooks/useCopyToClipboard'
export { useCountdown } from './hooks/useCountdown'
export { useAsyncResource } from './hooks/useAsyncResource'
export type { AsyncResource } from './hooks/useAsyncResource'

export { runBulk } from './lib/bulk'
export type { BulkItemResult, BulkSummary } from './lib/bulk'
export { remainingRefundableCents, validateRefundAmount, canProposeRefund, refundApproval } from './lib/refunds'
export { buildTimeline } from './lib/chargeTimeline'
export { formatCents, formatDateTime, parseCentsInput, formatCentsInput } from './lib/format'
export { maskPayerName, maskPayerEmail } from './lib/payer'
export { remainingUntil, formatRemaining } from './lib/countdown'
export { readErrorCode, describeError } from './lib/apiError'
export { PAGE_SIZE_OPTIONS, DEFAULT_CHARGE_LIST_STATE } from './lib/listState'
export type { ChargeListState } from './lib/listState'

export { resolvePaymentsMessages, interpolate, DEFAULT_PAYMENTS_LOCALE } from './locales'
export type { PaymentsMessages, PaymentsLocale } from './locales'

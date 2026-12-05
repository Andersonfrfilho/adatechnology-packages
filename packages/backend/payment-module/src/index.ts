/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export * from './schema'
export { runPaymentMigrations, paymentMigrationsFolder, PAYMENT_MIGRATIONS_TABLE } from './runMigrations'
export type { RunPaymentMigrationsParams } from './runMigrations'
export type { PaymentDatabase } from './database.types'
export { DrizzlePaymentStore, toSubscription } from './repositories/DrizzlePaymentStore'
export type {
  ApplyEventResult,
  Page,
  PaymentOverview,
  PaymentStore,
  StoredPaymentEvent,
  SubscriptionDecision,
} from './repositories/PaymentStore'
export { createPaymentModule } from './PaymentModule'
export type {
  CreatePaymentModuleParams,
  CustomerIdentity,
  PaymentModule,
  PaymentModuleConfig,
  PlanView,
} from './PaymentModule'
export { createPaymentRoutes, PAYMENT_SCOPE, PAYMENT_WEBHOOK_MAX_BYTES } from './http/routes'
export type { CreatePaymentRoutesParams } from './http/routes'

export { createChargeModule } from './charges/ChargeModule'
export type { ChargeModule, CreateChargeModuleParams } from './charges/ChargeModule'
export { DrizzleChargeStore } from './charges/DrizzleChargeStore'
export type { ChargeStore } from './charges/ChargeStore'
export {
  CHARGE_JOB_KIND,
  MANUAL_CHARGE_METHOD,
  REFUND_RECORD_STATUS,
  WEBHOOK_EVENT_STATUS,
} from './charges/charge.constant'
export type { ManualChargeMethod, RefundRecordStatus, WebhookEventStatus } from './charges/charge.constant'
export * from './charges/charge.errors'
export type {
  ChargeHookParams,
  ChargeHooks,
  ChargeQueue,
  ResolveChargeProvider,
  StoredCharge,
  StoredRefund,
  StoredWebhookEvent,
} from './charges/charge.types'
export type { CreateChargeInput, PreAuthorizeInput, RecordManualChargeInput, ChargeResult } from './charges/charges'
export type { ProposeRefundInput, RefundResult } from './charges/refunds'
export type { IngestWebhookInput, IngestWebhookResult, ProcessWebhookOutcome, RecoveryResult } from './charges/webhooks'
export { canAdvanceChargeStatus } from './charges/chargeStatus'
export { createChargeRoutes } from './http/chargeRoutes'
export type { CreateChargeRoutesParams } from './http/chargeRoutes'
export { toChargeDto, toChargeWithRefundsDto, toRefundDto } from './http/chargeDto'

export { createSavedCardsModule, hashCardToken, isCardExpired } from './savedCards/SavedCardsModule'
export type {
  CreateSavedCardsModuleParams,
  SaveCardInput,
  SavedCardSource,
  SavedCardsModule,
} from './savedCards/SavedCardsModule'
export { DrizzleSavedCardStore } from './savedCards/DrizzleSavedCardStore'
export type { SavedCardStore } from './savedCards/SavedCardStore'
export type {
  NewSavedCard,
  OwnerScope,
  SavedCardTokenCipher,
  SavedCardView,
  StoredSavedCard,
} from './savedCards/savedCard.types'

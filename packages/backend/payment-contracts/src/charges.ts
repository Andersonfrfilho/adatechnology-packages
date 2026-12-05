/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cobrança avulsa: o host cria uma cobrança (pedido de restaurante, compra única) e manda para a
 * pessoa pagar fora do app, por Pix ou por link de cartão. Diferente do checkout de assinatura, quem
 * gera o link é o provedor, na hora, pela API dele.
 *
 * É uma capacidade à parte (`ChargeProviderPort`) e não um método a mais no `PaymentProviderPort`:
 * a Hotmart não cobra avulso, o Mercado Pago sim. O host pergunta com `supportsCharges(provider)`.
 *
 * A credencial é de quem recebe. Num produto com várias empresas (cada restaurante com a conta
 * dele), o host cria um provedor por empresa com a credencial dela: o dinheiro cai direto na conta
 * da empresa, e o provedor não guarda nada entre chamadas.
 */

import type { Money, PaymentMethod } from './payment.types'
import type { PaymentProviderPort } from './providers'

/** Como a pessoa vai pagar esta cobrança. */
export const CHARGE_KIND = {
  /** Pix: QR code e copia-e-cola na hora. */
  PIX: 'pix',
  /** Link de pagamento do provedor (cartão de crédito/débito, e o que mais a conta aceitar). */
  PAYMENT_LINK: 'payment_link',
  /** Boleto bancário: URL do PDF e linha digitável. */
  BOLETO: 'boleto',
  /**
   * Pagamento dentro da página do host, no componente do provedor (Stripe Payment Element: cartão,
   * Apple Pay, Google Pay). O servidor só cria a intenção com o valor dele; o navegador confirma com
   * `embedded.clientSecret`. O número do cartão vai do navegador direto ao provedor, nunca ao host.
   */
  EMBEDDED: 'embedded',
} as const
export type ChargeKind = (typeof CHARGE_KIND)[keyof typeof CHARGE_KIND]
export const CHARGE_KIND_VALUES = Object.values(CHARGE_KIND) as [ChargeKind, ...ChargeKind[]]

/** Estado da cobrança, na língua do trio. */
export const CHARGE_STATUS = {
  PENDING: 'pending',
  /** Cartão pré-autorizado: o limite está reservado e falta capturar (ou liberar). */
  AUTHORIZED: 'authorized',
  APPROVED: 'approved',
  /** Recusada, cancelada ou expirada sem pagar. */
  FAILED: 'failed',
  REFUNDED: 'refunded',
  CHARGEBACK: 'chargeback',
} as const
export type ChargeStatus = (typeof CHARGE_STATUS)[keyof typeof CHARGE_STATUS]
export const CHARGE_STATUS_VALUES = Object.values(CHARGE_STATUS) as [ChargeStatus, ...ChargeStatus[]]

export type CreateChargeParams = {
  readonly kind: ChargeKind
  readonly amount: Money
  /** Id do pedido no host. Volta no webhook em `PaymentEvent.customerRef`. */
  readonly reference: string
  /** Texto curto que aparece no extrato/app do banco ("Pedido #123 - Restaurante X"). */
  readonly description: string
  /**
   * Chave de idempotência: a mesma chave não gera duas cobranças (o bot pode repetir a chamada).
   * Use algo estável, como `order-<id>-pix`.
   */
  readonly idempotencyKey: string
  /** Até quando a cobrança vale. Depois disso o provedor expira e o webhook avisa `payment_failed`. */
  readonly expiresAt: Date
  /** URL pública que o provedor chama quando o estado muda. */
  readonly notificationUrl?: string | undefined
  /** Só no link de pagamento: máximo de parcelas que a pessoa pode escolher (1 = à vista). */
  readonly maxInstallments?: number | undefined
  readonly payer?: ChargePayer | undefined
}

export type ChargePayer = {
  readonly email?: string | undefined
  readonly name?: string | undefined
  /** CPF ou CNPJ, só dígitos. Boleto e alguns provedores exigem. */
  readonly document?: string | undefined
  /** Pagador estrangeiro, sem CPF/CNPJ: o provedor decide se aceita sem documento. */
  readonly isForeign?: boolean | undefined
  /** Endereço de cobrança. Boleto de alguns provedores (Stripe, Mercado Pago) exige; vai só para o provedor. */
  readonly address?: ChargePayerAddress | undefined
}

export type ChargePayerAddress = {
  readonly street: string
  readonly number?: string | undefined
  readonly complement?: string | undefined
  readonly district?: string | undefined
  readonly city: string
  /** UF com duas letras. */
  readonly state: string
  /** CEP, só dígitos. */
  readonly postalCode: string
  /** ISO 3166-1 alfa-2; sem valor, `BR`. */
  readonly country?: string | undefined
}

export type Charge = {
  readonly provider: string
  /** Id da cobrança no provedor (pagamento no Pix, preferência no link). */
  readonly id: string
  readonly kind: ChargeKind
  readonly status: ChargeStatus
  readonly amount: Money
  readonly reference: string
  readonly expiresAt: Date | null
  /** Só no Pix. */
  readonly pix?: {
    /** O "copia e cola" (BR Code). */
    readonly copyPaste: string
    /** PNG do QR code em base64, sem o prefixo `data:`. */
    readonly qrCodeBase64: string | null
    /** Página do provedor com o QR, para quem abre no celular. */
    readonly ticketUrl: string | null
  }
  /** Só no boleto. */
  readonly boleto?: {
    /** PDF do boleto. */
    readonly url: string | null
    /** Linha digitável. */
    readonly identificationField: string | null
    readonly barCode: string | null
  }
  /** Só no link de pagamento (e na página da fatura, no boleto). */
  readonly paymentUrl?: string | undefined
  /**
   * Só no `embedded`: o segredo que o componente do provedor usa no navegador para confirmar esta
   * cobrança. Entregue só a quem vai pagar; nunca vai para log nem para banco (o provedor devolve de
   * novo em `resumeCharge`).
   */
  readonly embedded?: { readonly clientSecret: string } | undefined
  readonly paymentMethod: PaymentMethod | null
}

/** Estado de um estorno no provedor. */
export const REFUND_STATUS = {
  /** O dinheiro já voltou (ou está voltando) para quem pagou. */
  APPROVED: 'approved',
  /** O provedor aceitou o pedido e ainda vai processar. */
  PENDING: 'pending',
  /** O provedor recusou (saldo insuficiente na conta, prazo vencido...). */
  FAILED: 'failed',
} as const
export type RefundStatus = (typeof REFUND_STATUS)[keyof typeof REFUND_STATUS]
export const REFUND_STATUS_VALUES = Object.values(REFUND_STATUS) as [RefundStatus, ...RefundStatus[]]

export type RefundChargeParams = {
  /**
   * Id do **pagamento** no provedor (o `transactionId` do evento aprovado), não o da cobrança: no link
   * de cartão a cobrança é uma preferência, e quem tem dinheiro para devolver é o pagamento.
   */
  readonly paymentId: string
  /** Quanto devolver. Sem valor, devolve tudo o que ainda não foi devolvido. */
  readonly amount?: Money | undefined
  /** A mesma chave não devolve duas vezes (clique duplo, retry). Ex.: `refund-<pedido>-<n>`. */
  readonly idempotencyKey: string
}

export type ChargeRefund = {
  readonly provider: string
  /** Id do estorno no provedor. */
  readonly id: string
  readonly paymentId: string
  readonly amount: Money
  readonly status: RefundStatus
  readonly createdAt: Date
}

export type PreAuthorizeParams = {
  readonly amount: Money
  readonly reference: string
  readonly description: string
  readonly idempotencyKey: string
  /**
   * Token do cartão emitido pelo provedor (tokenização no navegador ou no provedor). O número do
   * cartão nunca passa por este contrato.
   */
  readonly cardToken: string
  /** IP de quem compra (antifraude do provedor); nunca o do servidor. */
  readonly payerIp: string
  readonly payer?: ChargePayer | undefined
  readonly notificationUrl?: string | undefined
}

export type CaptureChargeParams = {
  /** Id da cobrança devolvido por `preAuthorize`. */
  readonly id: string
  /** Quanto capturar. Sem valor, captura tudo; provedor sem captura parcial recusa com erro permanente. */
  readonly amount?: Money | undefined
  readonly idempotencyKey: string
}

export interface ChargeProviderPort {
  /** Tipos de cobrança que este provedor gera. */
  readonly chargeKinds: readonly ChargeKind[]
  createCharge(params: CreateChargeParams): Promise<Charge>
  /**
   * Cancela uma cobrança ainda pendente (o pedido foi cancelado antes de pagar). Numa cobrança
   * pré-autorizada, cancelar libera o limite reservado.
   */
  cancelCharge?(params: { readonly id: string }): Promise<void>
  /**
   * Devolve um pagamento aprovado, inteiro ou em parte. O estorno total também chega pelo webhook
   * (`payment_refunded`); o parcial, em geral, não muda o estado do pagamento e só existe nesta resposta.
   */
  refundCharge?(params: RefundChargeParams): Promise<ChargeRefund>
  /** Reserva o valor no cartão (caução) sem cobrar. Devolve a cobrança com `status: 'authorized'`. */
  preAuthorize?(params: PreAuthorizeParams): Promise<Charge>
  /** Captura, inteira ou em parte, uma cobrança pré-autorizada. */
  captureCharge?(params: CaptureChargeParams): Promise<Charge>
  /**
   * Lê de novo uma cobrança no provedor, no estado atual. No `embedded` é como o host recupera o
   * `clientSecret` quando a pessoa volta à página (o segredo não é guardado).
   */
  resumeCharge?(params: { readonly id: string }): Promise<Charge>
}

/** O provedor relê a cobrança (e devolve o `clientSecret` do `embedded`)? */
export function supportsResume(
  provider: ChargeProviderPort,
): provider is ChargeProviderPort & Required<Pick<ChargeProviderPort, 'resumeCharge'>> {
  return typeof provider.resumeCharge === 'function'
}

/** O provedor pré-autoriza e captura cartão (caução)? */
export function supportsPreAuthorization(
  provider: ChargeProviderPort,
): provider is ChargeProviderPort & Required<Pick<ChargeProviderPort, 'preAuthorize' | 'captureCharge'>> {
  return typeof provider.preAuthorize === 'function' && typeof provider.captureCharge === 'function'
}

/** O provedor devolve pagamento de cobrança avulsa? */
export function supportsRefunds(
  provider: ChargeProviderPort,
): provider is ChargeProviderPort & Required<Pick<ChargeProviderPort, 'refundCharge'>> {
  return typeof provider.refundCharge === 'function'
}

export type ChargeCapablePaymentProvider = PaymentProviderPort & ChargeProviderPort

/** O provedor gera cobrança avulsa? Type guard para o host não precisar saber o nome. */
export function supportsCharges(provider: PaymentProviderPort): provider is ChargeCapablePaymentProvider {
  const candidate = provider as Partial<ChargeProviderPort>
  return typeof candidate.createCharge === 'function' && Array.isArray(candidate.chargeKinds)
}

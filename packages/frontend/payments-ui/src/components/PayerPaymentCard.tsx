/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cartão de quem vai pagar (site, WhatsApp, link): valor, prazo com contagem regressiva, Pix (QR e
 * copia e cola), botão do cartão e boleto. Mostra só o necessário para pagar; nenhum dado do pagador.
 */

import { CheckCircle2, Clock, ExternalLink, TimerOff } from 'lucide-react'

import { useCountdown } from '../hooks/useCountdown'
import { formatRemaining } from '../lib/countdown'
import { formatCents, formatDateTime, toQrImageSource } from '../lib/format'
import { usePaymentsContext, usePaymentsText } from '../providers/PaymentsProvider'
import type { BoletoPayment, PixPayment } from '../types/payments.types'
import { CopyField } from './CopyField'

export type PayerPaymentStatus = 'pending' | 'approved' | 'expired'

export type PayerPaymentCardProps = {
  readonly amountCents: number
  readonly currency?: string
  /** Texto curto do que se paga ("Sinal da reserva"). */
  readonly description?: string
  readonly status: PayerPaymentStatus
  /** Até quando vale. Passou e ainda pendente: a tela mostra "venceu" sozinha. */
  readonly expiresAt: string | null
  readonly pix?: PixPayment | null
  readonly paymentUrl?: string | null
  readonly boleto?: BoletoPayment | null
}

export function PayerPaymentCard(props: PayerPaymentCardProps) {
  const { now } = usePaymentsContext()
  const { messages, format, locale, timeZone } = usePaymentsText()
  const remaining = useCountdown(props.status === 'pending' ? props.expiresAt : null, now)
  const status: PayerPaymentStatus = props.status === 'pending' && remaining?.isExpired ? 'expired' : props.status
  const currency = props.currency ?? 'BRL'

  return (
    <section className={`apy-root apy-payer apy-payer--${status}`} aria-labelledby="apy-payer-title">
      <h2 id="apy-payer-title" className="apy-visually-hidden">
        {messages.payerCardTitle}
      </h2>
      <p className="apy-payer-label">{messages.payerAmountLabel}</p>
      <p className="apy-payer-amount">{formatCents(props.amountCents, locale, currency)}</p>
      {props.description ? <p className="apy-hint">{props.description}</p> : null}

      <div role="status" className="apy-payer-state">
        {status === 'approved' ? (
          <>
            <CheckCircle2 aria-hidden="true" className="apy-icon apy-icon--large" />
            <div>
              <strong>{messages.payerApprovedTitle}</strong>
              <p>{messages.payerApprovedText}</p>
            </div>
          </>
        ) : status === 'expired' ? (
          <>
            <TimerOff aria-hidden="true" className="apy-icon apy-icon--large" />
            <div>
              <strong>{messages.payerExpiredTitle}</strong>
              <p>{messages.payerExpiredText}</p>
            </div>
          </>
        ) : (
          <>
            <Clock aria-hidden="true" className="apy-icon apy-icon--large" />
            <div>
              <strong>{messages.payerPendingTitle}</strong>
              <p>{messages.payerPendingText}</p>
            </div>
          </>
        )}
      </div>

      {status === 'pending' && props.expiresAt && remaining ? (
        <p className="apy-payer-countdown">
          <span>{messages.payerExpiresIn}</span>{' '}
          <strong role="timer" aria-live="off" className="apy-number">
            {formatRemaining(remaining, messages.daysSuffix)}
          </strong>
          <span className="apy-hint">
            {format('payerExpiresAt', { date: formatDateTime(props.expiresAt, locale, timeZone) })}
          </span>
        </p>
      ) : null}

      {status === 'pending' ? (
        <div className="apy-stack">
          {props.pix ? (
            <div className="apy-stack">
              <h3 className="apy-section-title">{messages.payerPixTitle}</h3>
              <p className="apy-hint">{messages.payerPixSteps}</p>
              {props.pix.qrCodeBase64 ? (
                <img
                  className="apy-qr apy-qr--payer"
                  src={toQrImageSource(props.pix.qrCodeBase64)}
                  alt={messages.pixQrAlt}
                />
              ) : null}
              <CopyField
                label={messages.pixCopyPaste}
                value={props.pix.copyPaste}
                buttonLabel={messages.payerPixCopy}
              />
            </div>
          ) : null}
          {props.paymentUrl ? (
            <a
              className="apy-button apy-button--block"
              href={props.paymentUrl}
              target="_blank"
              rel="noreferrer noopener"
            >
              <ExternalLink aria-hidden="true" className="apy-icon" />
              <span>{messages.payerCardButton}</span>
              <span className="apy-visually-hidden">({messages.openInNewTab})</span>
            </a>
          ) : null}
          {props.boleto ? (
            <div className="apy-stack">
              <h3 className="apy-section-title">{messages.payerBoletoTitle}</h3>
              {props.boleto.identificationField ? (
                <CopyField
                  label={messages.boletoLine}
                  value={props.boleto.identificationField}
                  buttonLabel={messages.payerBoletoCopy}
                />
              ) : null}
              {props.boleto.url ? (
                <a
                  className="apy-button apy-button--ghost apy-button--block"
                  href={props.boleto.url}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <ExternalLink aria-hidden="true" className="apy-icon" />
                  <span>{messages.payerBoletoPdf}</span>
                  <span className="apy-visually-hidden">({messages.openInNewTab})</span>
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

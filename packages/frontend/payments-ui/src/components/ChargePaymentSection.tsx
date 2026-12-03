/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Como a pessoa paga: Pix (QR e copia e cola), link de cartão, boleto, ou o registro do balcão.
 */

import { ExternalLink } from 'lucide-react'

import { toQrImageSource } from '../lib/format'
import { chargeKindLabelKey, METHOD_LABEL_KEY } from '../lib/labels'
import { usePaymentsText } from '../providers/PaymentsProvider'
import { CHARGE_KIND, type Charge } from '../types/payments.types'
import { CopyField } from './CopyField'
import { ReceiptButton } from './ReceiptButton'

function OpenLink({ href, label }: { readonly href: string; readonly label: string }) {
  const { messages } = usePaymentsText()
  return (
    <a className="apy-button apy-button--ghost" href={href} target="_blank" rel="noreferrer noopener">
      <ExternalLink aria-hidden="true" className="apy-icon" />
      <span>{label}</span>
      <span className="apy-visually-hidden">({messages.openInNewTab})</span>
    </a>
  )
}

export function ChargePaymentSection({ charge }: { readonly charge: Charge }) {
  const { messages, format, labelActor } = usePaymentsText()
  const { pix, paymentUrl, boleto } = charge
  return (
    <section className="apy-section" aria-labelledby="apy-payment-title">
      <h3 id="apy-payment-title" className="apy-section-title">
        {messages.sectionPayment}
      </h3>
      {charge.kind === CHARGE_KIND.DESK ? (
        <div className="apy-stack">
          <p>{messages.deskNoPayment}</p>
          {charge.manualMethod ? (
            <p>
              <strong>{messages.deskMethodLabel}:</strong> {messages[METHOD_LABEL_KEY[charge.manualMethod]]}
            </p>
          ) : null}
          {charge.recordedBy ? <p>{format('deskRecordedBy', { actor: labelActor(charge.recordedBy) })}</p> : null}
          {charge.hasReceipt ? <ReceiptButton chargeId={charge.id} /> : null}
        </div>
      ) : (
        <div className="apy-stack">
          {charge.kind === CHARGE_KIND.PAYMENT_LINK && charge.paymentMethod ? (
            <p>
              <strong>{messages.columnKind}:</strong> {messages[chargeKindLabelKey(charge)]}
            </p>
          ) : null}
          {pix ? (
            <div className="apy-pix">
              {pix.qrCodeBase64 ? (
                <img className="apy-qr" src={toQrImageSource(pix.qrCodeBase64)} alt={messages.pixQrAlt} />
              ) : null}
              <div className="apy-stack apy-grow">
                <CopyField label={messages.pixCopyPaste} value={pix.copyPaste} />
                {pix.ticketUrl ? <OpenLink href={pix.ticketUrl} label={messages.pixTicketOpen} /> : null}
              </div>
            </div>
          ) : null}
          {paymentUrl ? (
            <>
              <CopyField label={messages.paymentLink} value={paymentUrl} />
              <OpenLink href={paymentUrl} label={messages.paymentLinkOpen} />
            </>
          ) : null}
          {boleto?.identificationField ? (
            <CopyField label={messages.boletoLine} value={boleto.identificationField} />
          ) : null}
          {boleto?.barCode ? <CopyField label={messages.boletoBarCode} value={boleto.barCode} /> : null}
          {boleto?.url ? <OpenLink href={boleto.url} label={messages.boletoPdf} /> : null}
        </div>
      )}
    </section>
  )
}

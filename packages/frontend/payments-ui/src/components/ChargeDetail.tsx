/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Detalhe de uma cobrança: resumo e pagador mascarado, histórico de situações, como pagar (Pix, link,
 * boleto), estornos com as regras de duas mãos e o registro de balcão.
 */

import { ArrowLeft } from 'lucide-react'
import { useCallback, useState } from 'react'

import { useAsyncResource } from '../hooks/useAsyncResource'
import { usePaymentsAdminApi, usePaymentsText } from '../providers/PaymentsProvider'
import { CHARGE_KIND, CHARGE_STATUS } from '../types/payments.types'
import { ChargePaymentSection } from './ChargePaymentSection'
import { ChargeSummary } from './ChargeSummary'
import { ChargeTimeline } from './ChargeTimeline'
import { DeskRecordForm } from './DeskRecordForm'
import { RefundsSection } from './RefundsSection'
import { ChargeStatusPill } from './StatusPills'

export type ChargeDetailProps = {
  readonly chargeId: string
  readonly onBack?: () => void
  /** Avisa o host quando algo mudou (estorno, balcão), para ele atualizar a lista ou a reserva. */
  readonly onChanged?: () => void
}

export function ChargeDetail({ chargeId, onBack, onChanged }: ChargeDetailProps) {
  const api = usePaymentsAdminApi()
  const { messages } = usePaymentsText()
  const [reloadKey, setReloadKey] = useState(0)
  const detail = useAsyncResource(() => api.getCharge(chargeId), `${chargeId}:${reloadKey}`)
  const charge = detail.data

  const handleChanged = useCallback(() => {
    setReloadKey((value) => value + 1)
    onChanged?.()
  }, [onChanged])

  if (detail.error) {
    return (
      <div className="apy-root apy-empty" role="alert">
        <p>{messages.loadError}</p>
        <button type="button" className="apy-button apy-button--ghost" onClick={detail.reload}>
          {messages.retry}
        </button>
      </div>
    )
  }
  if (!charge) {
    return (
      <p className="apy-root apy-empty" aria-busy="true">
        {messages.loading}
      </p>
    )
  }

  const canRecordDesk =
    Boolean(api.recordDeskCharge) &&
    charge.kind !== CHARGE_KIND.DESK &&
    (charge.status === CHARGE_STATUS.PENDING || charge.status === CHARGE_STATUS.FAILED)

  return (
    <article className="apy-root apy-detail" aria-labelledby="apy-detail-title">
      <div className="apy-detail-head">
        {onBack ? (
          <button type="button" className="apy-button apy-button--ghost" onClick={onBack}>
            <ArrowLeft aria-hidden="true" className="apy-icon" />
            <span>{messages.detailBack}</span>
          </button>
        ) : null}
        <h2 id="apy-detail-title" className="apy-title">
          {messages.detailTitle}
        </h2>
        <ChargeStatusPill status={charge.status} />
      </div>
      <div className="apy-detail-grid">
        <ChargeSummary charge={charge} />
        <ChargeTimeline charge={charge} />
        <ChargePaymentSection charge={charge} />
        <RefundsSection charge={charge} onChanged={handleChanged} />
      </div>
      {canRecordDesk ? (
        <section className="apy-section" aria-labelledby="apy-desk-title">
          <h3 id="apy-desk-title" className="apy-section-title">
            {messages.sectionDesk}
          </h3>
          <DeskRecordForm charge={charge} onRecorded={handleChanged} />
        </section>
      ) : null}
    </article>
  )
}

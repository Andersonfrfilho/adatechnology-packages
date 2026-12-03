/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Ações de uma cobrança na lista, só com ícone e tooltip. Ação sem método na API do host não aparece.
 */

import { Ban, Eye, Send } from 'lucide-react'

import { usePaymentsAdminApi, usePaymentsText } from '../providers/PaymentsProvider'
import { CHARGE_STATUS, type Charge } from '../types/payments.types'
import { IconButton } from './IconButton'

export type ChargeRowActionsProps = {
  readonly charge: Charge
  readonly onOpen: (charge: Charge) => void
  readonly onResend: (charge: Charge) => void
  readonly onCancel: (charge: Charge) => void
}

export function canResendCharge(charge: Pick<Charge, 'status'>): boolean {
  return charge.status === CHARGE_STATUS.PENDING
}

export function canCancelCharge(charge: Pick<Charge, 'status'>): boolean {
  return charge.status === CHARGE_STATUS.PENDING || charge.status === CHARGE_STATUS.AUTHORIZED
}

export function ChargeRowActions({ charge, onOpen, onResend, onCancel }: ChargeRowActionsProps) {
  const api = usePaymentsAdminApi()
  const { messages } = usePaymentsText()
  return (
    <div className="apy-row-actions">
      <IconButton label={messages.actionOpen} icon={Eye} onClick={() => onOpen(charge)} />
      {api.resendCharge && canResendCharge(charge) ? (
        <IconButton label={messages.actionResend} icon={Send} onClick={() => onResend(charge)} />
      ) : null}
      {api.cancelCharge && canCancelCharge(charge) ? (
        <IconButton label={messages.actionCancel} icon={Ban} isDanger onClick={() => onCancel(charge)} />
      ) : null}
    </div>
  )
}

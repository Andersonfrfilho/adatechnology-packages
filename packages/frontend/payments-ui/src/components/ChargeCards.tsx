/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Lista em cartões (celular): as mesmas informações da tabela, um cartão por cobrança.
 */

import { formatDateTime } from '../lib/format'
import { chargeKindLabelKey } from '../lib/labels'
import { usePaymentsText } from '../providers/PaymentsProvider'
import type { Charge } from '../types/payments.types'
import { ChargeAmount } from './ChargeAmount'
import { Checkbox } from './Checkbox'
import { ChargeRowActions, type ChargeRowActionsProps } from './ChargeRowActions'
import { ChargeStatusPill } from './StatusPills'

export type ChargeCardsProps = Omit<ChargeRowActionsProps, 'charge'> & {
  readonly charges: readonly Charge[]
  readonly selectedIds: ReadonlySet<string>
  readonly isSelectable: boolean
  readonly onToggleSelected: (id: string) => void
}

export function ChargeCards(props: ChargeCardsProps) {
  const { messages, format, locale, timeZone, labelReference, labelPurpose } = usePaymentsText()
  return (
    <ul className="apy-cards apy-only-narrow">
      {props.charges.map((charge) => (
        <li key={charge.id} className="apy-card">
          <div className="apy-card-head">
            {props.isSelectable ? (
              <Checkbox
                label={format('selectRow', { name: labelReference(charge.reference) })}
                isChecked={props.selectedIds.has(charge.id)}
                onChange={() => props.onToggleSelected(charge.id)}
              />
            ) : null}
            <button type="button" className="apy-link apy-card-title" onClick={() => props.onOpen(charge)}>
              {labelReference(charge.reference)}
            </button>
            <ChargeStatusPill status={charge.status} />
          </div>
          <dl className="apy-card-facts">
            <div>
              <dt>{messages.columnPurpose}</dt>
              <dd>{labelPurpose(charge.purpose)}</dd>
            </div>
            <div>
              <dt>{messages.columnKind}</dt>
              <dd>{messages[chargeKindLabelKey(charge)]}</dd>
            </div>
            <div>
              <dt>{messages.columnAmount}</dt>
              <dd>
                <ChargeAmount charge={charge} />
              </dd>
            </div>
            <div>
              <dt>{messages.columnDueAt}</dt>
              <dd>{charge.dueAt ? formatDateTime(charge.dueAt, locale, timeZone) : messages.noDueDate}</dd>
            </div>
            <div>
              <dt>{messages.columnCreatedAt}</dt>
              <dd>{formatDateTime(charge.createdAt, locale, timeZone)}</dd>
            </div>
          </dl>
          <ChargeRowActions
            charge={charge}
            onOpen={props.onOpen}
            onResend={props.onResend}
            onCancel={props.onCancel}
            busyIds={props.busyIds}
          />
        </li>
      ))}
    </ul>
  )
}

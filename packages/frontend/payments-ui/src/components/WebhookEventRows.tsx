/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Avisos em tabela (tela larga) e em cartões (celular), com o motivo da falha sempre à vista.
 */

import { RotateCw } from 'lucide-react'

import { formatDateTime } from '../lib/format'
import { usePaymentsText } from '../providers/PaymentsProvider'
import type { WebhookEvent } from '../types/payments.types'
import { Checkbox } from './Checkbox'
import { IconButton } from './IconButton'
import { WebhookStatusPill } from './StatusPills'

export type WebhookEventRowsProps = {
  readonly events: readonly WebhookEvent[]
  readonly selectedIds: ReadonlySet<string>
  readonly canReprocess: boolean
  readonly onToggleSelected: (id: string) => void
  readonly onSelectAll: (ids: ReadonlySet<string>) => void
  readonly onReprocess: (event: WebhookEvent) => void
}

export function WebhookEventRows(props: WebhookEventRowsProps) {
  const { messages, format, locale, timeZone, labelReference, labelProvider, labelWebhookType, labelWebhookReason } =
    usePaymentsText()
  const eventName = labelWebhookType
  const allSelected = props.events.length > 0 && props.events.every((event) => props.selectedIds.has(event.id))
  const isPartiallySelected = props.selectedIds.size > 0 && !allSelected
  const reasonOf = labelWebhookReason
  const referenceOf = (event: WebhookEvent) => (event.reference ? labelReference(event.reference) : '—')
  const reprocessButton = (event: WebhookEvent) =>
    props.canReprocess ? (
      <IconButton label={messages.webhookReprocess} icon={RotateCw} onClick={() => props.onReprocess(event)} />
    ) : null

  return (
    <>
      <div className="apy-table-wrap apy-only-wide">
        <table className="apy-table">
          <thead>
            <tr>
              {props.canReprocess ? (
                <th scope="col" className="apy-check-cell">
                  <Checkbox
                    label={messages.selectAll}
                    isChecked={allSelected}
                    isIndeterminate={isPartiallySelected}
                    onChange={() =>
                      props.onSelectAll(
                        props.selectedIds.size > 0 ? new Set() : new Set(props.events.map((event) => event.id)),
                      )
                    }
                  />
                </th>
              ) : null}
              <th scope="col">{messages.columnEvent}</th>
              <th scope="col">{messages.columnProvider}</th>
              <th scope="col">{messages.columnWebhookReference}</th>
              <th scope="col">{messages.columnStatus}</th>
              <th scope="col">{messages.columnReason}</th>
              <th scope="col" className="apy-number">
                {messages.columnAttempts}
              </th>
              <th scope="col">{messages.columnReceivedAt}</th>
              <th scope="col">{messages.columnActions}</th>
            </tr>
          </thead>
          <tbody>
            {props.events.map((event) => (
              <tr key={event.id}>
                {props.canReprocess ? (
                  <td className="apy-check-cell">
                    <Checkbox
                      label={format('selectRow', { name: eventName(event) })}
                      isChecked={props.selectedIds.has(event.id)}
                      onChange={() => props.onToggleSelected(event.id)}
                    />
                  </td>
                ) : null}
                <td>{eventName(event)}</td>
                <td>{labelProvider(event.provider)}</td>
                <td>{referenceOf(event)}</td>
                <td>
                  <WebhookStatusPill status={event.status} />
                </td>
                <td className="apy-wrap-cell">{reasonOf(event)}</td>
                <td className="apy-number">{event.attempts}</td>
                <td>{formatDateTime(event.receivedAt, locale, timeZone)}</td>
                <td>{reprocessButton(event)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="apy-cards apy-only-narrow">
        {props.events.map((event) => (
          <li key={event.id} className="apy-card">
            <div className="apy-card-head">
              {props.canReprocess ? (
                <Checkbox
                  label={format('selectRow', { name: eventName(event) })}
                  isChecked={props.selectedIds.has(event.id)}
                  onChange={() => props.onToggleSelected(event.id)}
                />
              ) : null}
              <strong className="apy-card-title">{eventName(event)}</strong>
              <WebhookStatusPill status={event.status} />
            </div>
            <dl className="apy-card-facts">
              <div>
                <dt>{messages.columnProvider}</dt>
                <dd>{labelProvider(event.provider)}</dd>
              </div>
              <div>
                <dt>{messages.columnWebhookReference}</dt>
                <dd>{referenceOf(event)}</dd>
              </div>
              <div>
                <dt>{messages.columnReason}</dt>
                <dd>{reasonOf(event)}</dd>
              </div>
              <div>
                <dt>{messages.columnAttempts}</dt>
                <dd>{event.attempts}</dd>
              </div>
              <div>
                <dt>{messages.columnReceivedAt}</dt>
                <dd>{formatDateTime(event.receivedAt, locale, timeZone)}</dd>
              </div>
            </dl>
            <div className="apy-row-actions">{reprocessButton(event)}</div>
          </li>
        ))}
      </ul>
    </>
  )
}

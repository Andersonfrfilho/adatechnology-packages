/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Lista em tabela (tela larga): zebrada, colunas ordenáveis, seleção e ações por linha.
 */

import { formatDateTime } from '../lib/format'
import type { ChargeListState } from '../lib/listState'
import { usePaymentsText } from '../providers/PaymentsProvider'
import { chargeKindLabelKey } from '../lib/labels'
import type { Charge, ChargeSortKey } from '../types/payments.types'
import { ChargeAmount } from './ChargeAmount'
import { Checkbox } from './Checkbox'
import { ChargeRowActions, type ChargeRowActionsProps } from './ChargeRowActions'
import { ChargeStatusPill } from './StatusPills'
import { SortHeader } from './SortHeader'

export type ChargeRowsTableProps = Omit<ChargeRowActionsProps, 'charge'> & {
  readonly charges: readonly Charge[]
  readonly state: Pick<ChargeListState, 'sort' | 'order'>
  readonly selectedIds: ReadonlySet<string>
  readonly isSelectable: boolean
  readonly onToggleSort: (sort: ChargeSortKey) => void
  readonly onToggleSelected: (id: string) => void
  readonly onSelectAll: (ids: ReadonlySet<string>) => void
}

export function ChargeRowsTable(props: ChargeRowsTableProps) {
  const { messages, format, locale, timeZone, labelReference, labelPurpose } = usePaymentsText()
  const allSelected = props.charges.length > 0 && props.charges.every((charge) => props.selectedIds.has(charge.id))
  const isPartiallySelected = props.selectedIds.size > 0 && !allSelected
  const direction = (sort: ChargeSortKey) => (props.state.sort === sort ? props.state.order : undefined)

  return (
    <div className="apy-table-wrap apy-only-wide">
      <table className="apy-table">
        <thead>
          <tr>
            {props.isSelectable ? (
              <th scope="col" className="apy-check-cell">
                <Checkbox
                  label={messages.selectAll}
                  isChecked={allSelected}
                  isIndeterminate={isPartiallySelected}
                  onChange={() =>
                    props.onSelectAll(
                      props.selectedIds.size > 0 ? new Set() : new Set(props.charges.map((charge) => charge.id)),
                    )
                  }
                />
              </th>
            ) : null}
            <th scope="col">{messages.columnReference}</th>
            <th scope="col">{messages.columnPurpose}</th>
            <th scope="col">{messages.columnKind}</th>
            <SortHeader
              label={messages.columnStatus}
              direction={direction('status')}
              onToggle={() => props.onToggleSort('status')}
            />
            <SortHeader
              label={messages.columnAmount}
              direction={direction('amountCents')}
              onToggle={() => props.onToggleSort('amountCents')}
            />
            <SortHeader
              label={messages.columnDueAt}
              direction={direction('dueAt')}
              onToggle={() => props.onToggleSort('dueAt')}
            />
            <SortHeader
              label={messages.columnCreatedAt}
              direction={direction('createdAt')}
              onToggle={() => props.onToggleSort('createdAt')}
            />
            <th scope="col">{messages.columnActions}</th>
          </tr>
        </thead>
        <tbody>
          {props.charges.map((charge) => (
            <tr key={charge.id}>
              {props.isSelectable ? (
                <td className="apy-check-cell">
                  <Checkbox
                    label={format('selectRow', { name: labelReference(charge.reference) })}
                    isChecked={props.selectedIds.has(charge.id)}
                    onChange={() => props.onToggleSelected(charge.id)}
                  />
                </td>
              ) : null}
              <td>
                <button type="button" className="apy-link" onClick={() => props.onOpen(charge)}>
                  {labelReference(charge.reference)}
                </button>
              </td>
              <td>{labelPurpose(charge.purpose)}</td>
              <td>{messages[chargeKindLabelKey(charge)]}</td>
              <td>
                <ChargeStatusPill status={charge.status} />
              </td>
              <td className="apy-number">
                <ChargeAmount charge={charge} />
              </td>
              <td>{charge.dueAt ? formatDateTime(charge.dueAt, locale, timeZone) : messages.noDueDate}</td>
              <td>{formatDateTime(charge.createdAt, locale, timeZone)}</td>
              <td>
                <ChargeRowActions
                  charge={charge}
                  onOpen={props.onOpen}
                  onResend={props.onResend}
                  onCancel={props.onCancel}
                  busyIds={props.busyIds}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

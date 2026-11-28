/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Quanto se comprou no período (por fornecedor, item ou mês) e como cada fornecedor entregou (no prazo, atraso
 * médio, itens com diferença).
 */

import { Field, SelectField, useAsyncResource } from '@adatechnology/recipes-ui'
import { REPORT_GROUPS, type ReportGroup } from '@adatechnology/purchase-contracts'
import { useState } from 'react'

import { monthToDate, money } from '../lib/format'
import { usePurchaseApi, usePurchaseText } from '../providers/PurchaseProvider'

export function PurchaseReportsWorkspace() {
  const api = usePurchaseApi()
  const text = usePurchaseText()
  const { messages, format } = text
  const [period, setPeriod] = useState(() => monthToDate())
  const [groupBy, setGroupBy] = useState<ReportGroup>('supplier')
  const valid = period.from !== '' && period.to !== '' && period.from <= period.to
  const spend = useAsyncResource(
    () => (api.getSpendReport && valid ? api.getSpendReport({ ...period, groupBy }) : Promise.resolve(undefined)),
    `${period.from}:${period.to}:${groupBy}`,
  )
  const performance = useAsyncResource(
    () => (api.getSupplierPerformance && valid ? api.getSupplierPerformance(period) : Promise.resolve(undefined)),
    `${period.from}:${period.to}`,
  )

  return (
    <section className="arc-root arc-workspace" aria-labelledby="apu-reports-title">
      <h1 className="arc-title" id="apu-reports-title">
        {messages.reportsTitle}
      </h1>
      <div className="arc-grid">
        <Field id="apu-report-from" label={messages.periodFrom}>
          {(aria) => <input id="apu-report-from" type="date" className="arc-input" value={period.from} onChange={(event) => setPeriod((current) => ({ ...current, from: event.target.value }))} {...aria} />}
        </Field>
        <Field id="apu-report-to" label={messages.periodTo}>
          {(aria) => <input id="apu-report-to" type="date" className="arc-input" value={period.to} onChange={(event) => setPeriod((current) => ({ ...current, to: event.target.value }))} {...aria} />}
        </Field>
        <SelectField
          id="apu-report-group"
          label={messages.groupBy}
          value={groupBy}
          options={REPORT_GROUPS.map((group) => ({ id: group, label: messages[`group_${group}`] }))}
          onChange={(value) => setGroupBy(value as ReportGroup)}
        />
      </div>
      {api.getSpendReport ? (
        spend.error ? (
          <p className="arc-empty" role="alert">
            {messages.loadError}
          </p>
        ) : !spend.data || spend.data.rows.length === 0 ? (
          <p className="arc-empty">{spend.isLoading ? messages.loading : messages.emptyReport}</p>
        ) : (
          <>
            <p className="arc-total">{format('spendTotal', { total: money(spend.data.total, text), count: spend.data.receiptCount })}</p>
            <div className="arc-table-wrap">
              <table className="arc-table arc-table--cards">
                <thead>
                  <tr>
                    <th scope="col">{messages[`group_${groupBy}`]}</th>
                    <th scope="col">{messages.columnReceipts}</th>
                    <th scope="col">{messages.columnTotal}</th>
                  </tr>
                </thead>
                <tbody>
                  {spend.data.rows.map((row) => (
                    <tr key={row.key}>
                      <td data-label={messages[`group_${groupBy}`]}>{row.label}</td>
                      <td data-label={messages.columnReceipts} className="arc-number">{row.receiptCount}</td>
                      <td data-label={messages.columnTotal} className="arc-number">{money(row.total, text)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      ) : null}
      {api.getSupplierPerformance ? (
        <>
          <h2 className="arc-subtitle">{messages.performanceTitle}</h2>
          {!performance.data || performance.data.rows.length === 0 ? (
            <p className="arc-empty">{performance.isLoading ? messages.loading : messages.emptyReport}</p>
          ) : (
            <div className="arc-table-wrap">
              <table className="arc-table arc-table--cards">
                <thead>
                  <tr>
                    <th scope="col">{messages.columnSupplier}</th>
                    <th scope="col">{messages.columnOrders}</th>
                    <th scope="col">{messages.columnOnTime}</th>
                    <th scope="col">{messages.columnLate}</th>
                    <th scope="col">{messages.columnAverageLate}</th>
                    <th scope="col">{messages.columnDivergent}</th>
                    <th scope="col">{messages.columnTotal}</th>
                  </tr>
                </thead>
                <tbody>
                  {performance.data.rows.map((row) => (
                    <tr key={row.supplierId}>
                      <td data-label={messages.columnSupplier}>{row.supplierName}</td>
                      <td data-label={messages.columnOrders} className="arc-number">{row.orderCount}</td>
                      <td data-label={messages.columnOnTime} className="arc-number">{row.onTimeCount}</td>
                      <td data-label={messages.columnLate} className="arc-number">{row.lateCount}</td>
                      <td data-label={messages.columnAverageLate} className="arc-number">{row.averageDaysLate ?? '—'}</td>
                      <td data-label={messages.columnDivergent} className="arc-number">{`${row.divergentLineCount}/${row.receivedLineCount}`}</td>
                      <td data-label={messages.columnTotal} className="arc-number">{money(row.total, text)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}
    </section>
  )
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Perdas e diferenças de inventário em dinheiro: período (atalho ou datas digitadas), categoria, agrupamento da
 * tendência, totais, tabela ordenável com paginação no servidor e exportação CSV/Excel.
 */

import {
  ExportMenu,
  Field,
  Pagination,
  SelectField,
  SortHeader,
  buildSpreadsheetBlob,
  downloadBlob,
  formatCents,
  formatQuantity,
  useRecipesText,
  type ExportScope,
} from '@adatechnology/recipes-ui'
import type { ExportFormat } from '@adatechnology/recipe-contracts'
import { LOSS_CATEGORIES, type LossReportRow, type LossReportSort } from '@adatechnology/stock-contracts'

import { useLossReport, type LossReportState } from '../hooks/useLossReport'
import { maskDate } from '../lib/date'
import { lossRowsTable, PERIOD_PRESETS, type PeriodPreset } from '../lib/lossReport'
import { useStockApi, useStockText } from '../providers/StockProvider'
import { LossTrend } from './LossTrend'

function LossFilters({ state }: { readonly state: LossReportState }) {
  const { messages } = useStockText()
  const { filters, setFilter } = state
  const isCustom = filters.preset === 'custom'
  const invalid = isCustom && !state.period && filters.fromText.length === 10 && filters.toText.length === 10
  const presetLabel: Record<PeriodPreset, string> = {
    '7': messages.preset7,
    '30': messages.preset30,
    '90': messages.preset90,
    custom: messages.presetCustom,
  }
  return (
    <div className="arc-toolbar ast-report-filters">
      <SelectField
        id="ast-loss-preset"
        label={messages.periodPreset}
        value={filters.preset}
        options={PERIOD_PRESETS.map((preset) => ({ id: preset, label: presetLabel[preset] }))}
        onChange={(value) => setFilter('preset', value as PeriodPreset)}
      />
      {isCustom ? (
        <>
          <Field id="ast-loss-from" label={messages.periodFrom} {...(invalid ? { error: messages.invalidDate } : {})}>
            {(aria) => (
              <input
                id="ast-loss-from"
                className="arc-input"
                inputMode="numeric"
                placeholder="dd/mm/aaaa"
                value={filters.fromText}
                onChange={(event) => setFilter('fromText', maskDate(event.target.value))}
                {...aria}
              />
            )}
          </Field>
          <Field id="ast-loss-to" label={messages.periodTo}>
            {(aria) => (
              <input
                id="ast-loss-to"
                className="arc-input"
                inputMode="numeric"
                placeholder="dd/mm/aaaa"
                value={filters.toText}
                onChange={(event) => setFilter('toText', maskDate(event.target.value))}
                {...aria}
              />
            )}
          </Field>
        </>
      ) : null}
      <SelectField
        id="ast-loss-category"
        label={messages.lossCategory}
        value={filters.category}
        options={[
          { id: '', label: messages.allCategories },
          ...LOSS_CATEGORIES.map((category) => ({ id: category, label: messages[`lossCategory_${category}`] })),
        ]}
        onChange={(value) => setFilter('category', value as LossReportState['filters']['category'])}
      />
      <SelectField
        id="ast-loss-bucket"
        label={messages.bucket}
        value={filters.bucket}
        options={(['day', 'week', 'month'] as const).map((bucket) => ({
          id: bucket,
          label: messages[`bucket_${bucket}`],
        }))}
        onChange={(value) => setFilter('bucket', value as LossReportState['filters']['bucket'])}
      />
    </div>
  )
}

function LossTable({ state, rows }: { readonly state: LossReportState; readonly rows: readonly LossReportRow[] }) {
  const { messages } = useStockText()
  const { locale, currency, messages: recipeMessages } = useRecipesText()
  const header = (label: string, sort: LossReportSort) => (
    <SortHeader
      label={label}
      direction={state.sort === sort ? state.order : undefined}
      onToggle={() => state.toggleSort(sort)}
    />
  )
  return (
    <div className="arc-table-wrap">
      <table className="arc-table arc-table--cards">
        <thead>
          <tr>
            {header(messages.columnIngredient, 'ingredient')}
            {header(messages.columnCategory, 'category')}
            {header(messages.columnQuantity, 'quantity')}
            {header(messages.columnValue, 'value')}
            {header(messages.columnMovements, 'movements')}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.ingredientId}:${row.category}`}>
              <td data-label={messages.columnIngredient}>{row.ingredientName ?? row.ingredientId}</td>
              <td data-label={messages.columnCategory}>
                <span className={`arc-chip ast-loss ast-loss--${row.category}`}>
                  {messages[`lossCategory_${row.category}`]}
                </span>
              </td>
              <td
                data-label={messages.columnQuantity}
                className="arc-number"
              >{`${formatQuantity({ value: row.quantity, locale })} ${recipeMessages[`unit_${row.unit}`]}`}</td>
              <td data-label={messages.columnValue} className="arc-number">
                {formatCents({ cents: row.valueCents, locale, currency })}
                {row.unvaluedMovementCount > 0 ? (
                  <span className="arc-chip ast-status ast-status--below" title={messages.lossesHint}>
                    {`${messages.unvaluedMovements}: ${row.unvaluedMovementCount}`}
                  </span>
                ) : null}
              </td>
              <td data-label={messages.columnMovements} className="arc-number">
                {row.movementCount}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function LossReportWorkspace({ now }: { readonly now?: () => Date } = {}) {
  const api = useStockApi()
  const { messages } = useStockText()
  const { locale, currency, messages: recipeMessages } = useRecipesText()
  const state = useLossReport(now)
  if (!api.getLossReport) return null
  const data = state.report.data
  const categoryLabel = (row: LossReportRow) => messages[`lossCategory_${row.category}`]

  async function handleExport(scope: ExportScope, exportFormat: ExportFormat): Promise<void> {
    const rows = scope === 'all' ? await state.loadAllRows() : (data?.rows ?? [])
    const table = lossRowsTable({
      rows,
      categoryLabel,
      header: [
        messages.columnIngredient,
        messages.columnCategory,
        messages.columnQuantity,
        recipeMessages.columnUnit,
        messages.columnValue,
        messages.columnMovements,
      ],
    })
    downloadBlob(buildSpreadsheetBlob(table, exportFormat), `${messages.exportLossesFile}.${exportFormat}`)
  }

  return (
    <section className="arc-root arc-workspace" aria-labelledby="ast-losses-title">
      <h1 className="arc-title" id="ast-losses-title">
        {messages.lossesTitle}
      </h1>
      <p className="arc-hint">{messages.lossesHint}</p>
      <LossFilters state={state} />
      {state.report.error ? (
        <div className="arc-empty" role="alert">
          <p>{messages.loadError}</p>
          <button type="button" className="arc-button arc-button--ghost" onClick={state.report.reload}>
            {messages.retry}
          </button>
        </div>
      ) : !data ? (
        <p className="arc-empty">{messages.loading}</p>
      ) : (
        <>
          <dl className="arc-report">
            <div className={`arc-report-card${data.totals.valueCents > 0 ? ' arc-report-card--danger' : ''}`}>
              <dt>{messages.totalLoss}</dt>
              <dd>
                <strong>{formatCents({ cents: data.totals.valueCents, locale, currency })}</strong>
              </dd>
            </div>
            <div className="arc-report-card">
              <dt>{messages.totalMovements}</dt>
              <dd>
                <strong>{data.totals.movementCount}</strong>
              </dd>
            </div>
            {data.totals.byCategory.map((total) => (
              <div className="arc-report-card" key={total.category}>
                <dt>{messages[`lossCategory_${total.category}`]}</dt>
                <dd>
                  <strong>{formatCents({ cents: total.valueCents, locale, currency })}</strong>
                </dd>
              </div>
            ))}
          </dl>
          <LossTrend series={data.series} />
          <div className="arc-toolbar">
            <span className="arc-total" aria-live="polite">
              {data.pagination.total === 1
                ? recipeMessages.resultCountOne
                : recipeMessages.resultCount.replace('{count}', String(data.pagination.total))}
            </span>
            <div className="arc-toolbar-actions">
              <ExportMenu onExport={handleExport} canExportAll />
            </div>
          </div>
          {data.rows.length === 0 ? (
            <p className="arc-empty">{messages.emptyLosses}</p>
          ) : (
            <LossTable state={state} rows={data.rows} />
          )}
          <Pagination
            id="ast-losses-pagination"
            page={state.page}
            totalPages={data.pagination.totalPages}
            pageSize={state.pageSize}
            onPageChange={state.setPage}
            onPageSizeChange={state.setPageSize}
          />
        </>
      )}
    </section>
  )
}

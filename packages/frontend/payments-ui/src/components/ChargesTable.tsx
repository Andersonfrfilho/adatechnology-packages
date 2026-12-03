/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Lista de cobranças: busca à esquerda, filtros de situação e forma, total, exportação por callback
 * do host, ordenação, paginação no servidor, seleção com reenvio em massa (com resumo por item) e,
 * no celular, cartões com as mesmas informações.
 */

import { Send } from 'lucide-react'
import { useRef, useState } from 'react'

import { useBulkRun } from '../hooks/useBulkRun'
import { useChargeList } from '../hooks/useChargeList'
import { describeError } from '../lib/apiError'
import { KIND_LABEL_KEY, STATUS_LABEL_KEY } from '../lib/labels'
import { usePaymentsAdminApi, usePaymentsText } from '../providers/PaymentsProvider'
import {
  CHARGE_KIND_VALUES,
  CHARGE_STATUS_VALUES,
  type Charge,
  type ExportFormat,
  type ExportScope,
} from '../types/payments.types'
import { BulkResultPanel } from './BulkResultPanel'
import { ChargeCards } from './ChargeCards'
import { canResendCharge } from './ChargeRowActions'
import { ChargeRowsTable } from './ChargeRowsTable'
import { chargeRowLabel } from './chargeRowLabel'
import { ConfirmDialog } from './ConfirmDialog'
import { ExportMenu } from './ExportMenu'
import { FilterChips } from './FilterChips'
import { ListToolbar } from './ListToolbar'
import { Pagination } from './Pagination'

const NOT_RESENDABLE_CODE = 'NOT_RESENDABLE'

export type ChargesTableProps = {
  readonly onOpen: (charge: Charge) => void
  /** Fixa a lista numa referência do host (tela da reserva, do pedido). */
  readonly reference?: string
  readonly reloadKey?: number
  /** Esconde o título quando a tela do host já tem o dela. */
  readonly isTitleHidden?: boolean
}

export function ChargesTable({ onOpen, reference, reloadKey, isTitleHidden = false }: ChargesTableProps) {
  const api = usePaymentsAdminApi()
  const text = usePaymentsText()
  const { messages, format } = text
  const list = useChargeList({
    ...(reference ? { reference } : {}),
    ...(reloadKey === undefined ? {} : { reloadKey }),
  })
  const bulk = useBulkRun()
  const [statusMessage, setStatusMessage] = useState<string>()
  const [errorMessage, setErrorMessage] = useState<string>()
  const [pendingCancel, setPendingCancel] = useState<Charge>()
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set())
  const inFlightIds = useRef(new Set<string>())
  const page = list.charges.data
  const charges = page?.data ?? []
  const canBulkResend = Boolean(api.resendCharge)

  async function handleExport(scope: ExportScope, fileFormat: ExportFormat): Promise<void> {
    await api.exportCharges?.({
      scope,
      format: fileFormat,
      filters: list.filters,
      charges: scope === 'page' ? charges : [],
    })
  }

  async function runSingle(id: string, action: () => Promise<void>, doneMessage: string): Promise<void> {
    if (inFlightIds.current.has(id)) return
    inFlightIds.current.add(id)
    setBusyIds(new Set(inFlightIds.current))
    setStatusMessage(undefined)
    setErrorMessage(undefined)
    try {
      await action()
      setStatusMessage(doneMessage)
      list.charges.reload()
    } catch (error) {
      setErrorMessage(describeError(messages, error))
    } finally {
      inFlightIds.current.delete(id)
      setBusyIds(new Set(inFlightIds.current))
    }
  }

  function handleResend(charge: Charge): void {
    void runSingle(charge.id, () => api.resendCharge?.(charge.id) ?? Promise.resolve(), messages.actionResendDone)
  }

  async function handleBulkResend(): Promise<void> {
    const resend = api.resendCharge
    if (!resend) return
    const byId = new Map(charges.map((charge) => [charge.id, charge]))
    await bulk.run({
      ids: [...list.selectedIds],
      labelOf: (id) => {
        const charge = byId.get(id)
        return charge ? chargeRowLabel(text, charge) : id
      },
      action: (id) => {
        const charge = byId.get(id)
        return charge && canResendCharge(charge) ? resend(id) : Promise.reject({ code: NOT_RESENDABLE_CODE })
      },
    })
    list.charges.reload()
  }

  return (
    <section className="apy-root apy-list" aria-labelledby="apy-charges-title">
      <h2 id="apy-charges-title" className={isTitleHidden ? 'apy-visually-hidden' : 'apy-title'}>
        {messages.chargesTitle}
      </h2>
      <ListToolbar
        id="apy-charges"
        search={list.state.search}
        searchPlaceholder={messages.chargesSearchPlaceholder}
        onSearchChange={list.setSearch}
        total={page?.pagination.total}
        hasFilters={list.hasFilters}
        onClearFilters={list.clearFilters}
        filters={
          <>
            <FilterChips
              label={messages.filterStatus}
              options={CHARGE_STATUS_VALUES.map((value) => ({ value, label: messages[STATUS_LABEL_KEY[value]] }))}
              selected={list.state.statuses}
              onChange={list.setStatuses}
            />
            <FilterChips
              label={messages.filterKind}
              options={CHARGE_KIND_VALUES.map((value) => ({ value, label: messages[KIND_LABEL_KEY[value]] }))}
              selected={list.state.kinds}
              onChange={list.setKinds}
            />
          </>
        }
        actions={api.exportCharges ? <ExportMenu onExport={handleExport} /> : undefined}
      />
      {list.selectedIds.size > 0 && canBulkResend ? (
        <div
          className="apy-batch-bar"
          role="region"
          aria-label={format('selectedCount', { count: list.selectedIds.size })}
        >
          <span>{format('selectedCount', { count: list.selectedIds.size })}</span>
          <button
            type="button"
            className="apy-button apy-button--ghost"
            disabled={bulk.isRunning}
            onClick={() => void handleBulkResend()}
          >
            <Send aria-hidden="true" className="apy-icon" />
            <span>{bulk.isRunning ? messages.bulkRunning : messages.bulkResend}</span>
          </button>
        </div>
      ) : null}
      {bulk.summary ? <BulkResultPanel summary={bulk.summary} onDismiss={bulk.dismiss} /> : null}
      {statusMessage ? (
        <p role="status" className="apy-status apy-status--success">
          {statusMessage}
        </p>
      ) : null}
      {errorMessage ? (
        <p role="alert" className="apy-error">
          {errorMessage}
        </p>
      ) : null}
      {list.charges.error ? (
        <div className="apy-empty" role="alert">
          <p>{messages.loadError}</p>
          <button type="button" className="apy-button apy-button--ghost" onClick={list.charges.reload}>
            {messages.retry}
          </button>
        </div>
      ) : !page ? (
        <p className="apy-empty" aria-busy="true">
          {messages.loading}
        </p>
      ) : charges.length === 0 ? (
        <p className="apy-empty">{list.hasFilters ? messages.empty : messages.chargesEmpty}</p>
      ) : (
        <>
          <ChargeRowsTable
            charges={charges}
            state={list.state}
            selectedIds={list.selectedIds}
            isSelectable={canBulkResend}
            onToggleSort={list.toggleSort}
            onToggleSelected={list.toggleSelected}
            onSelectAll={list.setSelectedIds}
            onOpen={onOpen}
            onResend={handleResend}
            onCancel={setPendingCancel}
            busyIds={busyIds}
          />
          <ChargeCards
            charges={charges}
            selectedIds={list.selectedIds}
            isSelectable={canBulkResend}
            onToggleSelected={list.toggleSelected}
            onOpen={onOpen}
            onResend={handleResend}
            onCancel={setPendingCancel}
            busyIds={busyIds}
          />
        </>
      )}
      {page ? (
        <Pagination
          id="apy-charges"
          page={page.pagination.page}
          totalPages={page.pagination.totalPages}
          pageSize={list.state.pageSize}
          onPageChange={list.setPage}
          onPageSizeChange={list.setPageSize}
        />
      ) : null}
      {pendingCancel ? (
        <ConfirmDialog
          isDanger
          message={messages.confirmCancel}
          confirmLabel={messages.confirmCancelAction}
          cancelLabel={messages.confirmKeep}
          onCancel={() => setPendingCancel(undefined)}
          onConfirm={() => {
            const target = pendingCancel
            setPendingCancel(undefined)
            void runSingle(
              target.id,
              () => api.cancelCharge?.(target.id) ?? Promise.resolve(),
              messages.actionCancelDone,
            )
          }}
        />
      ) : null}
    </section>
  )
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Fornecedores: busca primeiro, filtro "só ativos", total, ordenação, paginação no servidor, exportação CSV/Excel,
 * criar, editar, ativar/desativar e excluir (fornecedor com entrada registrada só desativa).
 */

import {
  ConfirmDialog,
  ExportMenu,
  Feedback,
  ListToolbar,
  Pagination,
  SortHeader,
  buildSpreadsheetBlob,
  downloadBlob,
  formatDateTime,
  readErrorCode,
  useRecipesText,
  useAsyncResource,
  type ExportScope,
} from '@adatechnology/recipes-ui'
import type { ExportFormat } from '@adatechnology/recipe-contracts'
import { STOCK_ERROR_CODES, type Supplier, type SupplierSort, type SortOrder } from '@adatechnology/stock-contracts'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { useStockApi, useStockText } from '../providers/StockProvider'
import { SupplierDialog } from './SupplierDialog'

const EXPORT_PAGE_SIZE = 100

export function SuppliersWorkspace() {
  const api = useStockApi()
  const { messages } = useStockText()
  const { locale } = useRecipesText()
  const [search, setSearch] = useState('')
  const [onlyActive, setOnlyActive] = useState(false)
  const [sort, setSort] = useState<SupplierSort>('name')
  const [order, setOrder] = useState<SortOrder>('asc')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [editing, setEditing] = useState<Supplier | 'new'>()
  const [removing, setRemoving] = useState<Supplier>()
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string }>()
  const filters = { search, sort, order, ...(onlyActive ? { isActive: true } : {}) }
  const list = useAsyncResource(
    () => api.listSuppliers?.({ ...filters, page, pageSize }) ?? Promise.resolve(undefined),
    JSON.stringify({ ...filters, page, pageSize }),
  )
  if (!api.listSuppliers) return null
  const listSuppliers = api.listSuppliers
  const rows = list.data?.data ?? []

  function toggleSort(next: SupplierSort): void {
    if (next === sort) setOrder((current) => (current === 'asc' ? 'desc' : 'asc'))
    else {
      setSort(next)
      setOrder('asc')
    }
    setPage(1)
  }

  async function handleExport(scope: ExportScope, exportFormat: ExportFormat): Promise<void> {
    let all: readonly Supplier[] = rows
    if (scope === 'all') {
      const first = await listSuppliers({ ...filters, page: 1, pageSize: EXPORT_PAGE_SIZE })
      const pages = Array.from({ length: first.pagination.totalPages - 1 }, (_unused, index) => index + 2)
      const rest = await Promise.all(
        pages.map((number) => listSuppliers({ ...filters, page: number, pageSize: EXPORT_PAGE_SIZE })),
      )
      all = [first, ...rest].flatMap((result) => result.data)
    }
    const table = {
      header: [
        messages.supplierName,
        messages.supplierDocument,
        messages.supplierContact,
        messages.supplierEmail,
        messages.supplierPhone,
        messages.columnStatus,
      ],
      rows: all.map((row) => [
        row.name,
        row.document,
        row.contactName,
        row.email,
        row.phone,
        row.isActive ? messages.supplierActive : messages.supplierInactive,
      ]),
    }
    downloadBlob(buildSpreadsheetBlob(table, exportFormat), `${messages.exportSuppliersFile}.${exportFormat}`)
  }

  async function handleToggleActive(supplier: Supplier): Promise<void> {
    try {
      await api.updateSupplier?.(supplier.id, { isActive: !supplier.isActive })
      setFeedback({ kind: 'success', message: messages.savedSupplier })
      list.reload()
    } catch {
      setFeedback({ kind: 'error', message: messages.genericError })
    }
  }

  async function handleRemove(supplier: Supplier): Promise<void> {
    setRemoving(undefined)
    try {
      await api.deleteSupplier?.(supplier.id)
      setFeedback({ kind: 'success', message: messages.deletedSupplier })
      list.reload()
    } catch (error) {
      const inUse = readErrorCode(error) === STOCK_ERROR_CODES.SUPPLIER_IN_USE
      setFeedback({ kind: 'error', message: inUse ? messages.supplierInUse : messages.genericError })
    }
  }

  const sortHeader = (label: string, column: SupplierSort) => (
    <SortHeader label={label} direction={sort === column ? order : undefined} onToggle={() => toggleSort(column)} />
  )
  return (
    <section className="arc-root arc-workspace" aria-labelledby="ast-suppliers-title">
      <h1 className="arc-title" id="ast-suppliers-title">
        {messages.suppliersTitle}
      </h1>
      <ListToolbar
        id="ast-suppliers"
        search={search}
        searchPlaceholder={messages.supplierSearch}
        onSearchChange={(value) => {
          setSearch(value)
          setPage(1)
        }}
        total={list.data?.pagination.total}
        filters={
          <button
            type="button"
            className={`arc-filter-chip${onlyActive ? ' arc-filter-chip--on' : ''}`}
            aria-pressed={onlyActive}
            onClick={() => {
              setOnlyActive((value) => !value)
              setPage(1)
            }}
          >
            {messages.onlyActive}
          </button>
        }
        hasFilters={onlyActive || search !== ''}
        onClearFilters={() => {
          setOnlyActive(false)
          setSearch('')
          setPage(1)
        }}
        actions={
          <>
            <ExportMenu onExport={handleExport} canExportAll />
            {api.createSupplier ? (
              <button type="button" className="arc-button" onClick={() => setEditing('new')}>
                <Plus aria-hidden="true" className="arc-icon" />
                <span>{messages.newSupplier}</span>
              </button>
            ) : null}
          </>
        }
      />
      <Feedback feedback={feedback} />
      {list.error ? (
        <div className="arc-empty" role="alert">
          <p>{messages.loadError}</p>
          <button type="button" className="arc-button arc-button--ghost" onClick={list.reload}>
            {messages.retry}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="arc-empty">{list.isLoading ? messages.loading : messages.emptySuppliers}</p>
      ) : (
        <div className="arc-table-wrap">
          <table className="arc-table arc-table--cards">
            <thead>
              <tr>
                {sortHeader(messages.columnSupplier, 'name')}
                <th scope="col">{messages.columnDocument}</th>
                <th scope="col">{messages.columnContact}</th>
                <th scope="col">{messages.columnStatus}</th>
                {sortHeader(messages.columnUpdatedAt, 'updatedAt')}
                <th scope="col">
                  <span className="arc-visually-hidden">{messages.edit}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((supplier) => (
                <tr key={supplier.id}>
                  <td data-label={messages.columnSupplier}>{supplier.name}</td>
                  <td data-label={messages.columnDocument}>{supplier.document ?? messages.noMinimum}</td>
                  <td data-label={messages.columnContact}>
                    {[supplier.contactName, supplier.email, supplier.phone].filter(Boolean).join(' · ') ||
                      messages.noMinimum}
                  </td>
                  <td data-label={messages.columnStatus}>
                    <span className={`arc-chip ast-status ast-status--${supplier.isActive ? 'ok' : 'inactive'}`}>
                      {supplier.isActive ? messages.supplierActive : messages.supplierInactive}
                    </span>
                  </td>
                  <td data-label={messages.columnUpdatedAt}>{formatDateTime({ value: supplier.updatedAt, locale })}</td>
                  <td className="arc-row-actions">
                    {api.updateSupplier ? (
                      <>
                        <button
                          type="button"
                          className="arc-icon-button"
                          aria-label={messages.edit}
                          title={messages.edit}
                          onClick={() => setEditing(supplier)}
                        >
                          <Pencil aria-hidden="true" className="arc-icon" />
                        </button>
                        <button
                          type="button"
                          className="arc-button arc-button--ghost"
                          onClick={() => void handleToggleActive(supplier)}
                        >
                          {supplier.isActive ? messages.deactivate : messages.activate}
                        </button>
                      </>
                    ) : null}
                    {api.deleteSupplier ? (
                      <button
                        type="button"
                        className="arc-icon-button"
                        aria-label={messages.delete}
                        title={messages.delete}
                        onClick={() => setRemoving(supplier)}
                      >
                        <Trash2 aria-hidden="true" className="arc-icon" />
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        id="ast-suppliers-pagination"
        page={page}
        totalPages={list.data?.pagination.totalPages ?? 1}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(1)
        }}
      />
      {editing ? (
        <SupplierDialog
          {...(editing === 'new' ? {} : { supplier: editing })}
          onCancel={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined)
            setFeedback({ kind: 'success', message: messages.savedSupplier })
            list.reload()
          }}
        />
      ) : null}
      {removing ? (
        <ConfirmDialog
          message={messages.deleteSupplierConfirm}
          confirmLabel={messages.delete}
          isDanger
          onConfirm={() => void handleRemove(removing)}
          onCancel={() => setRemoving(undefined)}
        />
      ) : null}
    </section>
  )
}

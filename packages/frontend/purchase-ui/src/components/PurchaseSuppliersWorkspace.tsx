/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Fornecedores de Compras: busca por nome ou documento, condição de pagamento e prazo à vista, criar e editar quando
 * o host liga os métodos. Com Compras ligado, é esta a tela de fornecedores (a do estoque fica só leitura).
 */

import { ListToolbar, Pagination, useAsyncResource, useDebouncedValue } from '@adatechnology/recipes-ui'
import { formatPaymentTerms, type Supplier } from '@adatechnology/purchase-contracts'
import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'

import { usePurchaseApi, usePurchaseText } from '../providers/PurchaseProvider'
import { PurchaseSupplierDialog } from './PurchaseSupplierDialog'

export function PurchaseSuppliersWorkspace() {
  const api = usePurchaseApi()
  const { messages } = usePurchaseText()
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 300)
  const [onlyActive, setOnlyActive] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [editing, setEditing] = useState<Supplier | 'new'>()
  const [version, setVersion] = useState(0)
  const suppliers = useAsyncResource(
    () =>
      api.listSuppliers({
        page,
        pageSize,
        ...(onlyActive ? { isActive: true } : {}),
        ...(debounced.trim() ? { search: debounced.trim() } : {}),
      }),
    `${page}:${pageSize}:${onlyActive}:${debounced}:${version}`,
  )
  const rows = suppliers.data?.data ?? []

  return (
    <section className="arc-root arc-workspace" aria-labelledby="apu-suppliers-title">
      <h1 className="arc-title" id="apu-suppliers-title">
        {messages.suppliersTitle}
      </h1>
      <ListToolbar
        id="apu-suppliers"
        search={search}
        searchPlaceholder={messages.searchSuppliers}
        onSearchChange={(value) => {
          setSearch(value)
          setPage(1)
        }}
        total={suppliers.data?.pagination.total}
        hasFilters={!onlyActive}
        onClearFilters={() => setOnlyActive(true)}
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
            {messages.supplierActive}
          </button>
        }
        actions={
          api.createSupplier ? (
            <button type="button" className="arc-button" onClick={() => setEditing('new')}>
              <Plus aria-hidden size={16} /> {messages.newSupplier}
            </button>
          ) : null
        }
      />
      {suppliers.error ? (
        <div className="arc-empty" role="alert">
          <p>{messages.loadError}</p>
          <button type="button" className="arc-button arc-button--ghost" onClick={suppliers.reload}>
            {messages.retry}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="arc-empty">{suppliers.isLoading ? messages.loading : messages.emptySuppliers}</p>
      ) : (
        <div className="arc-table-wrap">
          <table className="arc-table arc-table--cards">
            <thead>
              <tr>
                <th scope="col">{messages.supplierName}</th>
                <th scope="col">{messages.supplierDocument}</th>
                <th scope="col">{messages.supplierWhatsapp}</th>
                <th scope="col">{messages.paymentTerms}</th>
                <th scope="col">{messages.supplierLeadTime}</th>
                <th scope="col">{messages.columnStatus}</th>
                <th scope="col">
                  <span className="arc-visually-hidden">{messages.edit}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((supplier) => (
                <tr key={supplier.id}>
                  <td data-label={messages.supplierName}>{supplier.name}</td>
                  <td data-label={messages.supplierDocument}>{supplier.document ?? '—'}</td>
                  <td data-label={messages.supplierWhatsapp}>{supplier.whatsapp ?? '—'}</td>
                  <td data-label={messages.paymentTerms}>{formatPaymentTerms(supplier.paymentTermDays)}</td>
                  <td data-label={messages.supplierLeadTime} className="arc-number">{supplier.leadTimeDays ?? '—'}</td>
                  <td data-label={messages.columnStatus}>{supplier.isActive ? messages.supplierActive : messages.supplierInactive}</td>
                  <td>
                    {api.updateSupplier ? (
                      <button type="button" className="arc-button arc-button--ghost" aria-label={`${messages.edit} ${supplier.name}`} onClick={() => setEditing(supplier)}>
                        <Pencil aria-hidden size={16} />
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
        id="apu-suppliers-pagination"
        page={page}
        totalPages={suppliers.data?.pagination.totalPages ?? 1}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(1)
        }}
      />
      {editing ? (
        <PurchaseSupplierDialog
          {...(editing === 'new' ? {} : { supplier: editing })}
          onSaved={() => {
            setEditing(undefined)
            setVersion((value) => value + 1)
          }}
          onCancel={() => setEditing(undefined)}
        />
      ) : null}
    </section>
  )
}

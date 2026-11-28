/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Pedidos de compra: busca por número ou fornecedor, filtro por situação e "só atrasados", paginação no servidor,
 * o pedido a um clique e o novo pedido quando o host liga `createOrder`.
 */

import { ListToolbar, Pagination, useAsyncResource, useDebouncedValue } from '@adatechnology/recipes-ui'
import { OPEN_ORDER_STATUSES, type DispatchChannel, type OrderStatus } from '@adatechnology/purchase-contracts'
import { Plus } from 'lucide-react'
import { useState } from 'react'

import { formatCivilDate, money } from '../lib/format'
import { usePurchaseApi, usePurchaseText } from '../providers/PurchaseProvider'
import { NewOrderDialog } from './NewOrderDialog'
import { OrderStatusChip } from './OrderStatusChip'
import { PurchaseOrderPanel } from './PurchaseOrderPanel'

const STATUS_FILTERS: readonly { readonly id: string; readonly statuses: readonly OrderStatus[] }[] = [
  { id: 'draft', statuses: ['draft'] },
  { id: 'pending_approval', statuses: ['pending_approval'] },
  { id: 'open', statuses: OPEN_ORDER_STATUSES },
  { id: 'received', statuses: ['received', 'closed'] },
  { id: 'canceled', statuses: ['canceled'] },
]

export type PurchaseOrdersWorkspaceProps = {
  /** Canais de envio ligados no host (`capabilities.dispatchChannels`). */
  readonly dispatchChannels?: readonly DispatchChannel[]
}

export function PurchaseOrdersWorkspace({ dispatchChannels }: PurchaseOrdersWorkspaceProps) {
  const api = usePurchaseApi()
  const text = usePurchaseText()
  const { messages, locale } = text
  const [search, setSearch] = useState('')
  const debounced = useDebouncedValue(search, 300)
  const [statusFilter, setStatusFilter] = useState<string>()
  const [lateOnly, setLateOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [openId, setOpenId] = useState<string>()
  const [isCreating, setIsCreating] = useState(false)
  const [version, setVersion] = useState(0)
  const statuses = STATUS_FILTERS.find((filter) => filter.id === statusFilter)?.statuses
  const orders = useAsyncResource(
    () =>
      api.listOrders({
        page,
        pageSize,
        ...(statuses ? { status: statuses } : {}),
        ...(lateOnly ? { lateOnly: true } : {}),
        ...(debounced.trim() !== '' ? { search: debounced.trim() } : {}),
      }),
    `${page}:${pageSize}:${statusFilter}:${lateOnly}:${debounced}:${version}`,
  )
  const rows = orders.data?.data ?? []
  const reload = () => setVersion((value) => value + 1)

  const statusLabel = (id: string) =>
    id === 'open' ? messages.status_sent : id === 'received' ? messages.status_received : messages[`status_${id as OrderStatus}`]

  return (
    <section className="arc-root arc-workspace" aria-labelledby="apu-orders-title">
      <h1 className="arc-title" id="apu-orders-title">
        {messages.ordersTitle}
      </h1>
      <ListToolbar
        id="apu-orders"
        search={search}
        searchPlaceholder={messages.searchOrders}
        onSearchChange={(value) => {
          setSearch(value)
          setPage(1)
        }}
        hasFilters={statusFilter !== undefined || lateOnly}
        onClearFilters={() => {
          setStatusFilter(undefined)
          setLateOnly(false)
          setPage(1)
        }}
        filters={
          <>
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                className={`arc-filter-chip${statusFilter === filter.id ? ' arc-filter-chip--on' : ''}`}
                aria-pressed={statusFilter === filter.id}
                onClick={() => {
                  setStatusFilter((current) => (current === filter.id ? undefined : filter.id))
                  setPage(1)
                }}
              >
                {statusLabel(filter.id)}
              </button>
            ))}
            <button
              type="button"
              className={`arc-filter-chip${lateOnly ? ' arc-filter-chip--on' : ''}`}
              aria-pressed={lateOnly}
              onClick={() => {
                setLateOnly((value) => !value)
                setPage(1)
              }}
            >
              {messages.onlyLate}
            </button>
          </>
        }
        actions={
          api.createOrder ? (
            <button type="button" className="arc-button" onClick={() => setIsCreating(true)}>
              <Plus aria-hidden size={16} /> {messages.newOrder}
            </button>
          ) : null
        }
      />
      {orders.error ? (
        <div className="arc-empty" role="alert">
          <p>{messages.loadError}</p>
          <button type="button" className="arc-button arc-button--ghost" onClick={orders.reload}>
            {messages.retry}
          </button>
        </div>
      ) : rows.length === 0 ? (
        <p className="arc-empty">{orders.isLoading ? messages.loading : messages.emptyOrders}</p>
      ) : (
        <div className="arc-table-wrap">
          <table className="arc-table arc-table--cards">
            <thead>
              <tr>
                <th scope="col">{messages.columnNumber}</th>
                <th scope="col">{messages.columnSupplier}</th>
                <th scope="col">{messages.columnStatus}</th>
                <th scope="col">{messages.columnExpectedAt}</th>
                <th scope="col">{messages.columnTotal}</th>
                <th scope="col">{messages.columnPayment}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((order) => (
                <tr key={order.id}>
                  <td data-label={messages.columnNumber}>
                    <button type="button" className="arc-link" onClick={() => setOpenId(order.id)}>
                      {`#${order.number}`}
                    </button>
                  </td>
                  <td data-label={messages.columnSupplier}>{order.supplierName ?? '—'}</td>
                  <td data-label={messages.columnStatus}>
                    <OrderStatusChip status={order.status} isLate={order.isLate} />
                  </td>
                  <td data-label={messages.columnExpectedAt}>{formatCivilDate(order.expectedAt, locale)}</td>
                  <td data-label={messages.columnTotal} className="arc-number">
                    {money(order.total, text)}
                  </td>
                  <td data-label={messages.columnPayment}>{messages[`payment_${order.paymentStatus}`]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        total={orders.data?.pagination.total}
        id="apu-orders-pagination"
        page={page}
        totalPages={orders.data?.pagination.totalPages ?? 1}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(1)
        }}
      />
      {openId ? (
        <PurchaseOrderPanel
          orderId={openId}
          {...(dispatchChannels ? { dispatchChannels } : {})}
          onChanged={reload}
          onDuplicated={(copy) => {
            reload()
            setOpenId(copy.id)
          }}
          onClose={() => setOpenId(undefined)}
        />
      ) : null}
      {isCreating ? (
        <NewOrderDialog
          onCreated={(order) => {
            setIsCreating(false)
            reload()
            setOpenId(order.id)
          }}
          onCancel={() => setIsCreating(false)}
        />
      ) : null}
    </section>
  )
}

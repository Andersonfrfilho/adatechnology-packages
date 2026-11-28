/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Um pedido: linhas com o que falta chegar, totais, situação, e só as ações que a situação permite e que o host
 * ligou (método ausente na API = botão ausente). Chegadas registradas no fim, com o "tentar de novo" quando o
 * estoque ou a conta a pagar falharam.
 */

import { formatDateTime, readErrorCode, toInputDecimal, useAsyncResource } from '@adatechnology/recipes-ui'
import {
  PURCHASE_ERROR_CODES,
  allowedActions,
  type DispatchChannel,
  type OrderAction,
  type PurchaseOrder,
  type Receipt,
} from '@adatechnology/purchase-contracts'
import { useState } from 'react'

import { formatCivilDate, money } from '../lib/format'
import { usePurchaseApi, usePurchaseText } from '../providers/PurchaseProvider'
import { OrderStatusChip } from './OrderStatusChip'
import { ReasonDialog } from './ReasonDialog'
import { ReceiveOrderForm } from './ReceiveOrderForm'
import { SendOrderDialog } from './SendOrderDialog'

export type PurchaseOrderPanelProps = {
  readonly orderId: string
  /** Canais de envio ligados no host; padrão: só copiar o texto. */
  readonly dispatchChannels?: readonly DispatchChannel[]
  readonly onChanged?: (order: PurchaseOrder) => void
  /** Pedido novo criado por "repetir pedido". */
  readonly onDuplicated?: (order: PurchaseOrder) => void
  readonly onClose: () => void
}

type Modal = 'send' | 'receive' | 'reject' | 'cancel' | 'close' | undefined

export function PurchaseOrderPanel(props: PurchaseOrderPanelProps) {
  const api = usePurchaseApi()
  const text = usePurchaseText()
  const { messages, format, locale } = text
  const [version, setVersion] = useState(0)
  const [modal, setModal] = useState<Modal>()
  const [error, setError] = useState<string>()
  const [isBusy, setIsBusy] = useState(false)
  const order = useAsyncResource(() => api.getOrder(props.orderId), `${props.orderId}:${version}`)
  const receipts = useAsyncResource(
    () =>
      api.listReceipts
        ? api.listReceipts({ orderId: props.orderId, page: 1, pageSize: 50 })
        : Promise.resolve({ data: [], pagination: { total: 0, page: 1, pageSize: 50, totalPages: 1 } }),
    `${props.orderId}:${version}`,
  )

  function changed(next: PurchaseOrder): void {
    setModal(undefined)
    setVersion((value) => value + 1)
    props.onChanged?.(next)
  }

  async function run(action: () => Promise<PurchaseOrder> | undefined): Promise<void> {
    setIsBusy(true)
    setError(undefined)
    try {
      const next = await action()
      if (next) changed(next)
    } catch (caught) {
      setError(readErrorCode(caught) === PURCHASE_ERROR_CODES.SELF_APPROVAL ? messages.selfApproval : messages.genericError)
    } finally {
      setIsBusy(false)
    }
  }

  const data = order.data
  const actions = data ? allowedActions(data.status) : []
  const can = (action: OrderAction) => actions.includes(action)
  const id = props.orderId

  return (
    <div className="arc-root arc-scrim" onClick={(event) => event.target === event.currentTarget && props.onClose()}>
      <section className="arc-dialog apu-dialog apu-dialog--wide" role="dialog" aria-modal="true" aria-labelledby="apu-order-title">
        {!data ? (
          <p className="arc-empty">{order.error ? messages.loadError : messages.loading}</p>
        ) : (
          <>
            <header className="apu-order-head">
              <h2 className="arc-title" id="apu-order-title">
                {format('orderTitle', { number: data.number })}
              </h2>
              <OrderStatusChip status={data.status} isLate={data.isLate} />
            </header>
            <dl className="apu-facts">
              <div>
                <dt>{messages.columnSupplier}</dt>
                <dd>{data.supplierName ?? '—'}</dd>
              </div>
              <div>
                <dt>{messages.columnExpectedAt}</dt>
                <dd>{formatCivilDate(data.expectedAt, locale)}</dd>
              </div>
              <div>
                <dt>{messages.columnPayment}</dt>
                <dd>{messages[`payment_${data.paymentStatus}`]}</dd>
              </div>
            </dl>
            {data.status === 'pending_approval' ? <p className="arc-hint">{messages.approvalNeeded}</p> : null}
            {data.rejectionReason ? <p className="arc-hint">{format('rejectedBecause', { reason: data.rejectionReason })}</p> : null}
            {data.cancelReason ? <p className="arc-hint">{format('canceledBecause', { reason: data.cancelReason })}</p> : null}
            {data.sentAt && data.sentVia ? (
              <p className="arc-hint">
                {format('sentVia', { channel: messages[`channel_${data.sentVia}`], date: formatDateTime({ value: data.sentAt, locale }) })}
              </p>
            ) : null}
            <div className="arc-table-wrap">
              <table className="arc-table arc-table--cards">
                <thead>
                  <tr>
                    <th scope="col">{messages.columnItem}</th>
                    <th scope="col">{messages.columnQuantity}</th>
                    <th scope="col">{messages.columnPending}</th>
                    <th scope="col">{messages.columnUnitPrice}</th>
                    <th scope="col">{messages.columnLineTotal}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lines.map((line) => (
                    <tr key={line.id}>
                      <td data-label={messages.columnItem}>{line.itemName}</td>
                      <td data-label={messages.columnQuantity} className="arc-number">{`${toInputDecimal({ value: line.quantity, locale })} ${line.purchaseUnit}`}</td>
                      <td data-label={messages.columnPending} className="arc-number">{`${toInputDecimal({ value: line.pendingQuantity, locale })} ${line.purchaseUnit}`}</td>
                      <td data-label={messages.columnUnitPrice} className="arc-number">{money(line.unitPrice, text)}</td>
                      <td data-label={messages.columnLineTotal} className="arc-number">{money(line.lineTotal, text)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="apu-totals">
              <div>
                <dt>{messages.subtotal}</dt>
                <dd>{money(data.subtotal, text)}</dd>
              </div>
              <div>
                <dt>{messages.freight}</dt>
                <dd>{money(data.freight, text)}</dd>
              </div>
              <div>
                <dt>{messages.discount}</dt>
                <dd>{money(data.discount, text)}</dd>
              </div>
              <div className="apu-totals-total">
                <dt>{messages.total}</dt>
                <dd>{money(data.total, text)}</dd>
              </div>
            </dl>
            <ReceiptsList receipts={receipts.data?.data ?? []} onRetry={api.retryReceipt ? (receiptId) => run(async () => {
              await api.retryReceipt?.(receiptId)
              return data
            }) : undefined} />
            {error ? (
              <p className="arc-error" role="alert">
                {error}
              </p>
            ) : null}
            <div className="arc-form-actions apu-actions">
              <button type="button" className="arc-button arc-button--ghost" onClick={props.onClose}>
                {messages.close}
              </button>
              {api.duplicateOrder ? (
                <button type="button" className="arc-button arc-button--ghost" disabled={isBusy} onClick={() => void run(async () => {
                  const copy = await api.duplicateOrder!(id)
                  props.onDuplicated?.(copy)
                  return copy
                })}>
                  {messages.actionDuplicate}
                </button>
              ) : null}
              {can('cancel') && api.cancelOrder ? (
                <button type="button" className="arc-button arc-button--danger" disabled={isBusy} onClick={() => setModal('cancel')}>
                  {messages.actionCancel}
                </button>
              ) : null}
              {can('close') && api.closeOrder ? (
                <button type="button" className="arc-button arc-button--ghost" disabled={isBusy} onClick={() => setModal('close')}>
                  {messages.actionClose}
                </button>
              ) : null}
              {can('reject') && api.rejectOrder ? (
                <button type="button" className="arc-button arc-button--ghost" disabled={isBusy} onClick={() => setModal('reject')}>
                  {messages.actionReject}
                </button>
              ) : null}
              {can('submit') && api.submitOrder ? (
                <button type="button" className="arc-button" disabled={isBusy} onClick={() => void run(() => api.submitOrder?.(id))}>
                  {messages.actionSubmit}
                </button>
              ) : null}
              {can('approve') && api.approveOrder ? (
                <button type="button" className="arc-button" disabled={isBusy} onClick={() => void run(() => api.approveOrder?.(id))}>
                  {messages.actionApprove}
                </button>
              ) : null}
              {can('send') && (api.sendOrder || api.getOrderMessage) ? (
                <button type="button" className="arc-button" disabled={isBusy} onClick={() => setModal('send')}>
                  {messages.actionSend}
                </button>
              ) : null}
              {can('receive') && api.receiveOrder ? (
                <button type="button" className="arc-button" disabled={isBusy} onClick={() => setModal('receive')}>
                  {messages.actionReceive}
                </button>
              ) : null}
            </div>
            {modal === 'send' ? (
              <SendOrderDialog order={data} channels={props.dispatchChannels ?? ['manual']} onSent={changed} onCancel={() => setModal(undefined)} />
            ) : null}
            {modal === 'receive' ? (
              <ReceiveOrderForm order={data} onReceived={() => changed(data)} onCancel={() => setModal(undefined)} />
            ) : null}
            {modal === 'reject' ? (
              <ReasonDialog title={messages.actionReject} label={messages.rejectReason} onCancel={() => setModal(undefined)} onConfirm={(reason) => run(() => api.rejectOrder?.(id, reason))} />
            ) : null}
            {modal === 'cancel' ? (
              <ReasonDialog title={messages.actionCancel} label={messages.cancelReason} isDanger onCancel={() => setModal(undefined)} onConfirm={(reason) => run(() => api.cancelOrder?.(id, reason))} />
            ) : null}
            {modal === 'close' ? (
              <ReasonDialog title={messages.actionClose} label={messages.closeReason} isRequired={false} onCancel={() => setModal(undefined)} onConfirm={(reason) => run(() => api.closeOrder?.(id, reason === '' ? undefined : reason))} />
            ) : null}
          </>
        )}
      </section>
    </div>
  )
}

function ReceiptsList({
  receipts,
  onRetry,
}: {
  readonly receipts: readonly Receipt[]
  readonly onRetry: ((receiptId: string) => Promise<void>) | undefined
}) {
  const text = usePurchaseText()
  const { messages, locale } = text
  return (
    <div>
      <h3 className="arc-subtitle">{messages.receiptsTitle}</h3>
      {receipts.length === 0 ? (
        <p className="arc-hint">{messages.noReceipts}</p>
      ) : (
        <ul className="apu-receipts">
          {receipts.map((receipt) => {
            const failed = receipt.stockStatus === 'failed' || receipt.payableStatus === 'failed'
            return (
              <li key={receipt.id}>
                <span>{formatDateTime({ value: receipt.receivedAt, locale })}</span>
                <span>{receipt.invoiceNumber ?? '—'}</span>
                <span className="arc-number">{money(receipt.total, text)}</span>
                {receipt.stockStatus === 'done' ? <span className="arc-chip">{messages.stockDone}</span> : null}
                {receipt.payableStatus === 'done' ? <span className="arc-chip">{messages.payableDone}</span> : null}
                {failed ? (
                  <span className="apu-failed">
                    <span className="arc-chip apu-status--late">{messages.integrationFailed}</span>
                    {onRetry ? (
                      <button type="button" className="arc-button arc-button--ghost" onClick={() => void onRetry(receipt.id)}>
                        {messages.retryIntegration}
                      </button>
                    ) : null}
                  </span>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

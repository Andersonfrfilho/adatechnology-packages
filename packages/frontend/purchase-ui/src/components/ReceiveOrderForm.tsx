/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Conferência de chegada: o que falta de cada linha já vem preenchido, ajusta o que chegou (parte fica a caminho),
 * preço, lote e validade; o XML da NF-e preenche tudo de uma vez. Frete, desconto e parcelas vão para a conta a pagar
 * quando o host liga o contas a pagar.
 */

import { Field, fromInputDecimal, readErrorCode, toInputDecimal } from '@adatechnology/recipes-ui'
import { PURCHASE_ERROR_CODES, type PurchaseOrder, type Receipt } from '@adatechnology/purchase-contracts'
import { FileUp } from 'lucide-react'
import { useMemo, useRef, useState, type FormEvent } from 'react'

import { formatCivilDate, money } from '../lib/format'
import { applyNfePreview, buildReceiveRows, rowDivergence, toReceiveInput, type ReceiveRow } from '../lib/receiveDraft'
import { usePurchaseApi, usePurchaseText } from '../providers/PurchaseProvider'

export type ReceiveOrderFormProps = {
  readonly order: PurchaseOrder
  readonly onReceived: (receipt: Receipt) => void
  readonly onCancel: () => void
}

type NumberField = 'quantity' | 'unitPrice'

function newKey(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
}

export function ReceiveOrderForm({ order, onReceived, onCancel }: ReceiveOrderFormProps) {
  const api = usePurchaseApi()
  const text = usePurchaseText()
  const { messages, format, locale } = text
  const [rows, setRows] = useState<ReceiveRow[]>(() => buildReceiveRows(order))
  const [texts, setTexts] = useState<Record<string, string>>(() => textsOf(buildReceiveRows(order), locale))
  const [invalid, setInvalid] = useState<ReadonlySet<string>>(new Set())
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [invoiceKey, setInvoiceKey] = useState('')
  const [freight, setFreight] = useState('')
  const [discount, setDiscount] = useState('')
  const [notes, setNotes] = useState('')
  const [installments, setInstallments] = useState<readonly { dueDate: string; amount: string }[]>([])
  const [info, setInfo] = useState<string>()
  const [error, setError] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  // Uma chave por abertura do formulário: clique duplo ou rede caindo não registram a chegada duas vezes.
  const idempotencyKey = useMemo(newKey, [])

  function textsOf(list: readonly ReceiveRow[], currentLocale: string): Record<string, string> {
    const next: Record<string, string> = {}
    for (const row of list) {
      next[`${row.orderLineId}:quantity`] = row.quantity === '' ? '' : toInputDecimal({ value: row.quantity, locale: currentLocale })
      next[`${row.orderLineId}:unitPrice`] = toInputDecimal({ value: row.unitPrice, locale: currentLocale })
    }
    return next
  }

  function changeNumber(row: ReceiveRow, field: NumberField, text: string): void {
    const key = `${row.orderLineId}:${field}`
    setTexts((current) => ({ ...current, [key]: text }))
    const parsed = text.trim() === '' ? '' : fromInputDecimal(text)
    setInvalid((current) => {
      const next = new Set(current)
      if (parsed === undefined) next.add(key)
      else next.delete(key)
      return next
    })
    if (parsed !== undefined) update(row.orderLineId, { [field]: parsed })
  }

  function update(orderLineId: string, patch: Partial<ReceiveRow>): void {
    setRows((current) => current.map((row) => (row.orderLineId === orderLineId ? { ...row, ...patch } : row)))
  }

  async function importNfe(file: File): Promise<void> {
    if (!api.previewNfe) return
    setError(undefined)
    setInfo(undefined)
    try {
      const preview = await api.previewNfe({ xml: await file.text(), orderId: order.id })
      if (preview.alreadyReceivedReceiptId) {
        setError(messages.nfeAlreadyReceived)
        return
      }
      const applied = applyNfePreview(rows, preview)
      setRows(applied.rows)
      setTexts(textsOf(applied.rows, locale))
      setInvalid(new Set())
      setInvoiceNumber(preview.number)
      setInvoiceKey(preview.accessKey)
      setFreight(toInputDecimal({ value: preview.freight, locale }))
      setDiscount(toInputDecimal({ value: preview.discount, locale }))
      setInstallments(preview.installments.map(({ dueDate, amount }) => ({ dueDate, amount })))
      const parts = [format('nfeImported', { number: preview.number, issuer: preview.issuer.name, count: applied.matched })]
      if (applied.unmatched > 0) parts.push(format('nfeNotMatched', { count: applied.unmatched }))
      setInfo(parts.join(' '))
    } catch (caught) {
      setError(readErrorCode(caught) === PURCHASE_ERROR_CODES.NFE_INVALID ? messages.nfeInvalid : messages.genericError)
    }
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (!api.receiveOrder) return
    const freightValue = freight.trim() === '' ? '' : fromInputDecimal(freight)
    const discountValue = discount.trim() === '' ? '' : fromInputDecimal(discount)
    if (invalid.size > 0 || freightValue === undefined || discountValue === undefined) {
      setError(messages.invalidNumber)
      return
    }
    const input = toReceiveInput({
      rows,
      idempotencyKey,
      extras: { invoiceNumber, invoiceKey, freight: freightValue, discount: discountValue, notes, installments },
    })
    if (!input) {
      setError(messages.nothingToReceive)
      return
    }
    setIsSaving(true)
    setError(undefined)
    try {
      onReceived(await api.receiveOrder(order.id, input))
    } catch (caught) {
      const code = readErrorCode(caught)
      setError(
        code === PURCHASE_ERROR_CODES.INVOICE_ALREADY_RECEIVED
          ? messages.invoiceTaken
          : code === PURCHASE_ERROR_CODES.INSTALLMENTS_MISMATCH
            ? messages.installmentsHint
            : messages.genericError,
      )
    } finally {
      setIsSaving(false)
    }
  }

  const numberInput = (row: ReceiveRow, field: NumberField, label: string) => {
    const key = `${row.orderLineId}:${field}`
    return (
      <input
        className="arc-input arc-number-input"
        inputMode="decimal"
        aria-label={`${label} · ${row.itemName}`}
        aria-invalid={invalid.has(key)}
        value={texts[key] ?? ''}
        onChange={(event) => changeNumber(row, field, event.target.value)}
      />
    )
  }

  return (
    <div className="arc-root arc-scrim" onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <form className="arc-dialog apu-dialog apu-dialog--wide" role="dialog" aria-modal="true" aria-labelledby="apu-receive-title" onSubmit={handleSubmit} noValidate>
        <h2 className="arc-title" id="apu-receive-title">
          {format('receiveTitle', { number: order.number })}
        </h2>
        <p className="arc-hint">{messages.receiveHint}</p>
        {api.previewNfe ? (
          <div className="arc-toolbar">
            <input
              ref={fileInput}
              type="file"
              accept=".xml,text/xml,application/xml"
              className="arc-visually-hidden"
              aria-label={messages.importNfe}
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) void importNfe(file)
              }}
            />
            <button type="button" className="arc-button arc-button--ghost" onClick={() => fileInput.current?.click()}>
              <FileUp aria-hidden size={16} /> {messages.importNfe}
            </button>
          </div>
        ) : null}
        {info ? (
          <p className="arc-hint" role="status">
            {info}
          </p>
        ) : null}
        <div className="arc-table-wrap">
          <table className="arc-table arc-table--cards">
            <thead>
              <tr>
                <th scope="col">{messages.columnItem}</th>
                <th scope="col">{messages.columnPending}</th>
                <th scope="col">{messages.columnReceived}</th>
                <th scope="col">{messages.columnUnitPrice}</th>
                <th scope="col">{messages.columnBatch}</th>
                <th scope="col">{messages.columnExpiresAt}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const divergence = rowDivergence(row)
                return (
                  <tr key={row.orderLineId}>
                    <td data-label={messages.columnItem}>
                      {row.itemName}
                      {divergence !== 'none' ? (
                        <>
                          <span className="arc-chip apu-divergence">{messages[`divergence_${divergence}`]}</span>
                          <input
                            className="arc-input"
                            aria-label={`${messages.divergenceReason} · ${row.itemName}`}
                            placeholder={messages.divergenceReason}
                            maxLength={500}
                            value={row.divergenceReason}
                            onChange={(event) => update(row.orderLineId, { divergenceReason: event.target.value })}
                          />
                        </>
                      ) : null}
                    </td>
                    <td data-label={messages.columnPending} className="arc-number">
                      {`${toInputDecimal({ value: row.pendingQuantity, locale })} ${row.purchaseUnit}`}
                    </td>
                    <td data-label={messages.columnReceived}>{numberInput(row, 'quantity', messages.columnReceived)}</td>
                    <td data-label={messages.columnUnitPrice}>{numberInput(row, 'unitPrice', messages.columnUnitPrice)}</td>
                    <td data-label={messages.columnBatch}>
                      <input
                        className="arc-input"
                        aria-label={`${messages.columnBatch} · ${row.itemName}`}
                        maxLength={80}
                        value={row.batchCode}
                        onChange={(event) => update(row.orderLineId, { batchCode: event.target.value })}
                      />
                    </td>
                    <td data-label={messages.columnExpiresAt}>
                      <input
                        type="date"
                        className="arc-input"
                        aria-label={`${messages.columnExpiresAt} · ${row.itemName}`}
                        value={row.expiresAt}
                        onChange={(event) => update(row.orderLineId, { expiresAt: event.target.value })}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="arc-grid">
          <Field id="apu-receive-invoice" label={messages.invoiceNumber}>
            {(aria) => <input id="apu-receive-invoice" className="arc-input" maxLength={20} value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} {...aria} />}
          </Field>
          <Field id="apu-receive-key" label={messages.invoiceKey}>
            {(aria) => <input id="apu-receive-key" className="arc-input" inputMode="numeric" maxLength={60} value={invoiceKey} onChange={(event) => setInvoiceKey(event.target.value)} {...aria} />}
          </Field>
          <Field id="apu-receive-freight" label={messages.freight}>
            {(aria) => <input id="apu-receive-freight" className="arc-input" inputMode="decimal" value={freight} onChange={(event) => setFreight(event.target.value)} {...aria} />}
          </Field>
          <Field id="apu-receive-discount" label={messages.discount}>
            {(aria) => <input id="apu-receive-discount" className="arc-input" inputMode="decimal" value={discount} onChange={(event) => setDiscount(event.target.value)} {...aria} />}
          </Field>
        </div>
        {installments.length > 0 ? (
          <div>
            <h3 className="arc-subtitle">{messages.installments}</h3>
            <ul className="apu-installments">
              {installments.map((installment, index) => (
                <li key={`${installment.dueDate}:${index}`}>
                  {format('installmentLine', {
                    number: index + 1,
                    date: formatCivilDate(installment.dueDate, locale),
                    amount: money(installment.amount, text),
                  })}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="arc-hint">{messages.installmentsHint}</p>
        )}
        <Field id="apu-receive-notes" label={messages.notes}>
          {(aria) => <textarea id="apu-receive-notes" className="arc-input arc-textarea" maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} {...aria} />}
        </Field>
        {error ? (
          <p className="arc-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="arc-form-actions">
          <button type="button" className="arc-button arc-button--ghost" onClick={onCancel}>
            {messages.cancel}
          </button>
          <button type="submit" className="arc-button" disabled={isSaving || !api.receiveOrder}>
            {messages.actionReceive}
          </button>
        </div>
      </form>
    </div>
  )
}

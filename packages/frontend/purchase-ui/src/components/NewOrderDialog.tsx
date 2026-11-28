/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Pedido novo: fornecedor, itens do catálogo dele (preço sugerido = o último pago) ou item avulso, previsão de
 * entrega e observações. Nasce rascunho; enviar para aprovação e para o fornecedor é no painel do pedido.
 */

import { Field, SelectField, fromInputDecimal, toInputDecimal, useAsyncResource } from '@adatechnology/recipes-ui'
import type { OrderLineInput, PurchaseOrder, SupplierItem } from '@adatechnology/purchase-contracts'
import { Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { money } from '../lib/format'
import { usePurchaseApi, usePurchaseText } from '../providers/PurchaseProvider'

export type NewOrderDialogProps = {
  readonly supplierId?: string
  readonly onCreated: (order: PurchaseOrder) => void
  readonly onCancel: () => void
}

type DraftLine = {
  readonly key: number
  readonly supplierItemId: string
  readonly itemName: string
  readonly purchaseUnit: string
  readonly quantity: string
  readonly unitPrice: string
}

const FREE_ITEM = ''

export function NewOrderDialog({ supplierId: initialSupplier, onCreated, onCancel }: NewOrderDialogProps) {
  const api = usePurchaseApi()
  const text = usePurchaseText()
  const { messages, format, locale } = text
  const [supplierId, setSupplierId] = useState(initialSupplier ?? '')
  const [lines, setLines] = useState<DraftLine[]>([])
  const [expectedAt, setExpectedAt] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)
  const suppliers = useAsyncResource(() => api.listSuppliers({ page: 1, pageSize: 100, isActive: true }), 'suppliers')
  const items = useAsyncResource<readonly SupplierItem[]>(
    () => (supplierId && api.listSupplierItems ? api.listSupplierItems(supplierId) : Promise.resolve([])),
    supplierId,
  )
  const itemList = (items.data ?? []).filter((item) => item.isActive)

  function addLine(): void {
    const first = itemList[0]
    setLines((current) => [
      ...current,
      {
        key: Date.now() + current.length,
        supplierItemId: first?.id ?? FREE_ITEM,
        itemName: '',
        purchaseUnit: '',
        quantity: '1',
        unitPrice: first?.lastPrice ? toInputDecimal({ value: first.lastPrice, locale }) : '',
      },
    ])
  }

  function update(key: number, patch: Partial<DraftLine>): void {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))
  }

  function chooseItem(key: number, supplierItemId: string): void {
    const item = itemList.find((candidate) => candidate.id === supplierItemId)
    update(key, {
      supplierItemId,
      ...(item?.lastPrice ? { unitPrice: toInputDecimal({ value: item.lastPrice, locale }) } : {}),
    })
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    if (!api.createOrder) return
    if (!supplierId) {
      setError(messages.chooseSupplier)
      return
    }
    if (lines.length === 0) {
      setError(messages.noLines)
      return
    }
    const input: OrderLineInput[] = []
    for (const line of lines) {
      const quantity = fromInputDecimal(line.quantity)
      const unitPrice = line.unitPrice.trim() === '' ? '' : fromInputDecimal(line.unitPrice)
      if (quantity === undefined || unitPrice === undefined) {
        setError(messages.invalidNumber)
        return
      }
      const free = line.supplierItemId === FREE_ITEM
      if (free && (line.itemName.trim() === '' || line.purchaseUnit.trim() === '')) {
        setError(messages.requiredField)
        return
      }
      input.push({
        quantity,
        ...(unitPrice !== '' ? { unitPrice } : {}),
        ...(free ? { itemName: line.itemName.trim(), purchaseUnit: line.purchaseUnit.trim() } : { supplierItemId: line.supplierItemId }),
      })
    }
    setIsSaving(true)
    setError(undefined)
    try {
      onCreated(
        await api.createOrder({
          supplierId,
          lines: input,
          ...(expectedAt ? { expectedAt } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }),
      )
    } catch {
      setError(messages.genericError)
    } finally {
      setIsSaving(false)
    }
  }

  const itemOptions = [
    ...itemList.map((item) => ({
      id: item.id,
      label: `${item.itemName} (${item.purchaseUnit})${item.lastPrice ? ` · ${format('lastPrice', { price: money(item.lastPrice, text) })}` : ''}`,
    })),
    { id: FREE_ITEM, label: `${messages.itemName}…` },
  ]

  return (
    <div className="arc-root arc-scrim" onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <form className="arc-dialog apu-dialog apu-dialog--wide" role="dialog" aria-modal="true" aria-labelledby="apu-new-order-title" onSubmit={handleSubmit} noValidate>
        <h2 className="arc-title" id="apu-new-order-title">
          {messages.newOrder}
        </h2>
        <div className="arc-grid">
          <SelectField
            id="apu-new-order-supplier"
            label={messages.columnSupplier}
            value={supplierId}
            options={[
              { id: '', label: messages.chooseSupplier },
              ...(suppliers.data?.data ?? []).map((supplier) => ({ id: supplier.id, label: supplier.name })),
            ]}
            onChange={(value) => {
              setSupplierId(value)
              setLines([])
            }}
          />
          <Field id="apu-new-order-expected" label={messages.columnExpectedAt}>
            {(aria) => <input id="apu-new-order-expected" type="date" className="arc-input" value={expectedAt} onChange={(event) => setExpectedAt(event.target.value)} {...aria} />}
          </Field>
        </div>
        {lines.map((line, index) => (
          <div className="apu-line" key={line.key}>
            <SelectField id={`apu-line-item-${line.key}`} label={`${messages.columnItem} ${index + 1}`} value={line.supplierItemId} options={itemOptions} onChange={(value) => chooseItem(line.key, value)} />
            {line.supplierItemId === FREE_ITEM ? (
              <>
                <Field id={`apu-line-name-${line.key}`} label={messages.itemName}>
                  {(aria) => <input id={`apu-line-name-${line.key}`} className="arc-input" maxLength={160} value={line.itemName} onChange={(event) => update(line.key, { itemName: event.target.value })} {...aria} />}
                </Field>
                <Field id={`apu-line-unit-${line.key}`} label={messages.purchaseUnit}>
                  {(aria) => <input id={`apu-line-unit-${line.key}`} className="arc-input" maxLength={20} value={line.purchaseUnit} onChange={(event) => update(line.key, { purchaseUnit: event.target.value })} {...aria} />}
                </Field>
              </>
            ) : null}
            <Field id={`apu-line-qty-${line.key}`} label={messages.columnQuantity}>
              {(aria) => <input id={`apu-line-qty-${line.key}`} className="arc-input arc-number-input" inputMode="decimal" value={line.quantity} onChange={(event) => update(line.key, { quantity: event.target.value })} {...aria} />}
            </Field>
            <Field id={`apu-line-price-${line.key}`} label={messages.columnUnitPrice}>
              {(aria) => <input id={`apu-line-price-${line.key}`} className="arc-input arc-number-input" inputMode="decimal" value={line.unitPrice} onChange={(event) => update(line.key, { unitPrice: event.target.value })} {...aria} />}
            </Field>
            <button type="button" className="arc-button arc-button--ghost" aria-label={`${messages.removeLine} ${index + 1}`} onClick={() => setLines((current) => current.filter((candidate) => candidate.key !== line.key))}>
              <Trash2 aria-hidden size={16} />
            </button>
          </div>
        ))}
        <button type="button" className="arc-button arc-button--ghost" disabled={!supplierId} onClick={addLine}>
          <Plus aria-hidden size={16} /> {messages.addLine}
        </button>
        <Field id="apu-new-order-notes" label={messages.notes}>
          {(aria) => <textarea id="apu-new-order-notes" className="arc-input arc-textarea" maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} {...aria} />}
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
          <button type="submit" className="arc-button" disabled={isSaving}>
            {messages.save}
          </button>
        </div>
      </form>
    </div>
  )
}

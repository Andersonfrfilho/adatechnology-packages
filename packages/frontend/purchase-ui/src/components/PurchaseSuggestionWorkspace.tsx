/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Sugestão de compra por fornecedor: o que falta (mínimo do estoque e, com a ficha técnica ligada, a produção
 * prevista), já descontado o que está a caminho, arredondado para a embalagem do fornecedor. Marca os fornecedores e
 * cria um rascunho para cada.
 */

import { Feedback, toInputDecimal, useAsyncResource, useRecipesText } from '@adatechnology/recipes-ui'
import type { PurchaseOrder } from '@adatechnology/purchase-contracts'
import { useState } from 'react'

import { money } from '../lib/format'
import { usePurchaseApi, usePurchaseText } from '../providers/PurchaseProvider'

export type PurchaseSuggestionWorkspaceProps = {
  readonly onOrdersCreated?: (orders: readonly PurchaseOrder[]) => void
}

export function PurchaseSuggestionWorkspace({ onOrdersCreated }: PurchaseSuggestionWorkspaceProps) {
  const api = usePurchaseApi()
  const text = usePurchaseText()
  const { messages, format, locale } = text
  const recipesText = useRecipesText()
  const [version, setVersion] = useState(0)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string }>()
  const [isSaving, setIsSaving] = useState(false)
  const suggestion = useAsyncResource(
    () => (api.getSuggestion ? api.getSuggestion({}) : Promise.resolve({ groups: [], hasDemandSource: false })),
    String(version),
  )
  const groups = suggestion.data?.groups ?? []
  const quantity = (value: string | null, unit: string) =>
    value === null ? '—' : `${toInputDecimal({ value, locale })} ${unit}`
  const unitLabel = (unit: string) => recipesText.messages[`unit_${unit}` as keyof typeof recipesText.messages] ?? unit

  function toggle(supplierId: string): void {
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(supplierId)) next.delete(supplierId)
      else next.add(supplierId)
      return next
    })
  }

  async function createOrders(): Promise<void> {
    if (!api.createOrdersFromSuggestion || selected.size === 0) return
    setIsSaving(true)
    setFeedback(undefined)
    try {
      const orders = await api.createOrdersFromSuggestion({ supplierIds: [...selected] })
      setFeedback({ kind: 'success', message: format('ordersCreated', { count: orders.length }) })
      setSelected(new Set())
      setVersion((value) => value + 1)
      onOrdersCreated?.(orders)
    } catch {
      setFeedback({ kind: 'error', message: messages.genericError })
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="arc-root arc-workspace" aria-labelledby="apu-suggestion-title">
      <h1 className="arc-title" id="apu-suggestion-title">
        {messages.suggestionTitle}
      </h1>
      <p className="arc-hint">{messages.suggestionHint}</p>
      <Feedback feedback={feedback} />
      {suggestion.error ? (
        <div className="arc-empty" role="alert">
          <p>{messages.loadError}</p>
          <button type="button" className="arc-button arc-button--ghost" onClick={suggestion.reload}>
            {messages.retry}
          </button>
        </div>
      ) : groups.length === 0 ? (
        <p className="arc-empty">{suggestion.isLoading ? messages.loading : messages.suggestionEmpty}</p>
      ) : (
        groups.map((group) => (
          <article className="apu-group" key={group.supplierId ?? 'none'}>
            <header className="apu-group-head">
              {group.supplierId && api.createOrdersFromSuggestion ? (
                <label className="apu-check">
                  <input type="checkbox" checked={selected.has(group.supplierId)} onChange={() => toggle(group.supplierId!)} />
                  <span className="arc-subtitle">{group.supplierName}</span>
                </label>
              ) : (
                <span className="arc-subtitle">{group.supplierName ?? messages.noSupplier}</span>
              )}
              <span className="arc-number">{`${messages.estimated}: ${money(group.estimatedTotal, text)}`}</span>
              {group.belowMinimumOrder ? <span className="arc-chip apu-status--late">{messages.belowMinimumOrder}</span> : null}
            </header>
            <div className="arc-table-wrap">
              <table className="arc-table arc-table--cards">
                <thead>
                  <tr>
                    <th scope="col">{messages.columnItem}</th>
                    <th scope="col">{messages.columnNeeded}</th>
                    <th scope="col">{messages.columnOnHand}</th>
                    <th scope="col">{messages.columnIncoming}</th>
                    <th scope="col">{messages.columnSuggested}</th>
                    <th scope="col">{messages.estimated}</th>
                  </tr>
                </thead>
                <tbody>
                  {group.lines.map((line) => (
                    <tr key={line.itemRef}>
                      <td data-label={messages.columnItem}>{line.itemName}</td>
                      <td data-label={messages.columnNeeded} className="arc-number">{quantity(line.shortageQuantity, unitLabel(line.stockUnit))}</td>
                      <td data-label={messages.columnOnHand} className="arc-number">{quantity(line.onHandQuantity, unitLabel(line.stockUnit))}</td>
                      <td data-label={messages.columnIncoming} className="arc-number">{quantity(line.incomingQuantity, unitLabel(line.stockUnit))}</td>
                      <td data-label={messages.columnSuggested} className="arc-number">{quantity(line.suggestedQuantity, line.purchaseUnit ?? '')}</td>
                      <td data-label={messages.estimated} className="arc-number">{line.estimatedTotal ? money(line.estimatedTotal, text) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        ))
      )}
      {api.createOrdersFromSuggestion && groups.some((group) => group.supplierId) ? (
        <div className="arc-form-actions">
          <button type="button" className="arc-button" disabled={isSaving || selected.size === 0} onClick={() => void createOrders()}>
            {messages.createOrders}
          </button>
        </div>
      ) : null}
    </section>
  )
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Fornecedores preferidos do insumo (painel de estoque): ordem de preferência, código no fornecedor, embalagem,
 * último preço informado e a última compra com custo (dos lotes recebidos).
 */

import {
  Feedback,
  Field,
  formatMoney,
  formatQuantity,
  fromInputDecimal,
  SelectField,
  useAsyncResource,
  useRecipesText,
} from '@adatechnology/recipes-ui'
import { RECIPE_UNITS, type RecipeUnit } from '@adatechnology/recipe-contracts'
import type { IngredientSupplier } from '@adatechnology/stock-contracts'
import { X } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { formatDate } from '../lib/date'
import { useStockApi, useStockText } from '../providers/StockProvider'

type Form = { supplierId: string; sku: string; packSize: string; packUnit: string; lastPrice: string; priority: string }
const EMPTY_FORM: Form = { supplierId: '', sku: '', packSize: '', packUnit: '', lastPrice: '', priority: '0' }
const SUPPLIER_OPTIONS_LIMIT = 100
const MAX_PRIORITY = 1000

function LinkRow({ link, onRemove }: { readonly link: IngredientSupplier; readonly onRemove?: () => void }) {
  const { messages, format } = useStockText()
  const { locale, currency, messages: recipeMessages } = useRecipesText()
  const pack =
    link.packSize && link.packUnit
      ? `${formatQuantity({ value: link.packSize, locale })} ${recipeMessages[`unit_${link.packUnit}`]}`
      : null
  const purchase = link.lastPurchase
  return (
    <li className="arc-line">
      <div className="arc-line-head">
        <strong>{link.supplierName}</strong>
        {link.isSupplierActive ? null : (
          <span className="arc-chip ast-status ast-status--inactive">{messages.supplierInactive}</span>
        )}
        {onRemove ? (
          <button
            type="button"
            className="arc-icon-button"
            aria-label={messages.removePreferredSupplier}
            title={messages.removePreferredSupplier}
            onClick={onRemove}
          >
            <X aria-hidden="true" className="arc-icon" />
          </button>
        ) : null}
      </div>
      <p className="arc-hint">
        {[
          link.supplierSku ? `${messages.supplierSku}: ${link.supplierSku}` : null,
          pack ? `${messages.packSize}: ${pack}` : null,
          link.lastPrice ? `${messages.lastPrice}: ${formatMoney({ value: link.lastPrice, locale, currency })}` : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p className="arc-hint">
        {`${messages.lastPurchase}: `}
        {purchase
          ? format('lastPurchaseValue', {
              cost: formatMoney({ value: purchase.costPerUnit, locale, currency }),
              unit: recipeMessages[`unit_${purchase.unit}`],
              date: formatDate({ value: purchase.receivedAt, locale }),
            })
          : messages.noLastPurchase}
      </p>
    </li>
  )
}

export function IngredientSuppliersSection({ ingredientId }: { readonly ingredientId: string }) {
  const api = useStockApi()
  const { messages } = useStockText()
  const { messages: recipeMessages } = useRecipesText()
  const [version, setVersion] = useState(0)
  const [form, setForm] = useState<Form>(EMPTY_FORM)
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({})
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string }>()
  const links = useAsyncResource(
    () => api.listIngredientSuppliers?.(ingredientId) ?? Promise.resolve(undefined),
    `${ingredientId}:${version}`,
  )
  const suppliers = useAsyncResource(
    () =>
      api.listSuppliers?.({ page: 1, pageSize: SUPPLIER_OPTIONS_LIMIT, isActive: true, sort: 'name', order: 'asc' }) ??
      Promise.resolve(undefined),
    'suppliers',
  )
  if (!api.listIngredientSuppliers) return null
  const linked = new Set((links.data ?? []).map((link) => link.supplierId))
  const options = (suppliers.data?.data ?? []).filter((supplier) => !linked.has(supplier.id))

  function change(field: keyof Form, value: string): void {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function validate(): Partial<Record<keyof Form, string>> {
    const next: Partial<Record<keyof Form, string>> = {}
    if (!form.supplierId) next.supplierId = messages.requiredField
    if (form.packSize.trim() && !fromInputDecimal(form.packSize)) next.packSize = messages.invalidDecimal
    if (form.lastPrice.trim() && !fromInputDecimal(form.lastPrice)) next.lastPrice = messages.invalidDecimal
    const priority = Number(form.priority)
    if (!Number.isInteger(priority) || priority < 0 || priority > MAX_PRIORITY) next.priority = messages.invalidInteger
    return next
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    const next = validate()
    setErrors(next)
    if (Object.keys(next).length > 0 || !api.setIngredientSupplier) return
    try {
      await api.setIngredientSupplier(ingredientId, form.supplierId, {
        supplierSku: form.sku.trim() || null,
        packSize: form.packSize.trim() ? (fromInputDecimal(form.packSize) ?? null) : null,
        packUnit: form.packSize.trim() && form.packUnit ? (form.packUnit as RecipeUnit) : null,
        lastPrice: form.lastPrice.trim() ? (fromInputDecimal(form.lastPrice) ?? null) : null,
        priority: Number(form.priority),
      })
      setForm(EMPTY_FORM)
      setVersion((value) => value + 1)
      setFeedback({ kind: 'success', message: messages.savedSupplier })
    } catch {
      setFeedback({ kind: 'error', message: messages.genericError })
    }
  }

  async function handleRemove(supplierId: string): Promise<void> {
    try {
      await api.removeIngredientSupplier?.(ingredientId, supplierId)
      setVersion((value) => value + 1)
    } catch {
      setFeedback({ kind: 'error', message: messages.genericError })
    }
  }

  const error = (field: keyof Form) => (errors[field] ? { error: errors[field] as string } : {})
  return (
    <section className="arc-section" aria-labelledby={`ast-preferred-${ingredientId}`}>
      <h3 className="arc-subtitle" id={`ast-preferred-${ingredientId}`}>
        {messages.preferredSuppliers}
      </h3>
      {(links.data ?? []).length === 0 ? (
        <p className="arc-empty">{links.isLoading ? messages.loading : messages.noPreferredSuppliers}</p>
      ) : (
        <ol className="arc-lines">
          {(links.data ?? []).map((link) => (
            <LinkRow
              key={link.supplierId}
              link={link}
              {...(api.removeIngredientSupplier ? { onRemove: () => void handleRemove(link.supplierId) } : {})}
            />
          ))}
        </ol>
      )}
      {api.setIngredientSupplier && api.listSuppliers ? (
        <form className="arc-grid" onSubmit={handleSubmit}>
          <SelectField
            id={`ast-preferred-supplier-${ingredientId}`}
            label={messages.batchSupplier}
            value={form.supplierId}
            options={[
              { id: '', label: messages.noSupplier },
              ...options.map((supplier) => ({ id: supplier.id, label: supplier.name })),
            ]}
            onChange={(value) => change('supplierId', value)}
          />
          <Field id={`ast-preferred-sku-${ingredientId}`} label={messages.supplierSku}>
            {(aria) => (
              <input
                id={`ast-preferred-sku-${ingredientId}`}
                className="arc-input"
                maxLength={100}
                value={form.sku}
                onChange={(event) => change('sku', event.target.value)}
                {...aria}
              />
            )}
          </Field>
          <Field id={`ast-preferred-pack-${ingredientId}`} label={messages.packSize} {...error('packSize')}>
            {(aria) => (
              <input
                id={`ast-preferred-pack-${ingredientId}`}
                className="arc-input arc-number-input"
                inputMode="decimal"
                value={form.packSize}
                onChange={(event) => change('packSize', event.target.value)}
                {...aria}
              />
            )}
          </Field>
          <SelectField
            id={`ast-preferred-pack-unit-${ingredientId}`}
            label={recipeMessages.fieldUnit}
            value={form.packUnit}
            options={[
              { id: '', label: messages.noMinimum },
              ...RECIPE_UNITS.map((unit) => ({ id: unit, label: recipeMessages[`unit_${unit}`] })),
            ]}
            onChange={(value) => change('packUnit', value)}
          />
          <Field id={`ast-preferred-price-${ingredientId}`} label={messages.lastPrice} {...error('lastPrice')}>
            {(aria) => (
              <input
                id={`ast-preferred-price-${ingredientId}`}
                className="arc-input arc-number-input"
                inputMode="decimal"
                value={form.lastPrice}
                onChange={(event) => change('lastPrice', event.target.value)}
                {...aria}
              />
            )}
          </Field>
          <Field id={`ast-preferred-priority-${ingredientId}`} label={messages.priority} {...error('priority')}>
            {(aria) => (
              <input
                id={`ast-preferred-priority-${ingredientId}`}
                className="arc-input arc-number-input"
                inputMode="numeric"
                value={form.priority}
                onChange={(event) => change('priority', event.target.value.replace(/\D/g, ''))}
                {...aria}
              />
            )}
          </Field>
          <div className="arc-form-actions">
            <button type="submit" className="arc-button arc-button--ghost">
              {messages.addPreferredSupplier}
            </button>
          </div>
        </form>
      ) : null}
      {errors.supplierId ? (
        <p className="arc-error" role="alert">
          {errors.supplierId}
        </p>
      ) : null}
      <Feedback feedback={feedback} />
    </section>
  )
}

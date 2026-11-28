/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Fornecedor de Compras: dados de contato, WhatsApp para o pedido, condição de pagamento (30/60/90), prazo de
 * entrega e pedido mínimo.
 */

import { Field, SelectField, fromInputDecimal, readErrorCode, toInputDecimal } from '@adatechnology/recipes-ui'
import {
  PURCHASE_ERROR_CODES,
  createSupplierSchema,
  formatPaymentTerms,
  parsePaymentTerms,
  type CreateSupplierInput,
  type Supplier,
} from '@adatechnology/purchase-contracts'
import { useState, type FormEvent } from 'react'

import { usePurchaseApi, usePurchaseText } from '../providers/PurchaseProvider'

export type PurchaseSupplierDialogProps = {
  readonly supplier?: Supplier
  readonly onSaved: (supplier: Supplier) => void
  readonly onCancel: () => void
}

type Form = {
  name: string
  document: string
  contactName: string
  email: string
  phone: string
  whatsapp: string
  paymentTerms: string
  leadTimeDays: string
  minimumOrderAmount: string
  notes: string
  isActive: 'true' | 'false'
}

type TextField = Exclude<keyof Form, 'isActive' | 'notes'>

export function PurchaseSupplierDialog({ supplier, onSaved, onCancel }: PurchaseSupplierDialogProps) {
  const api = usePurchaseApi()
  const { messages, locale } = usePurchaseText()
  const [form, setForm] = useState<Form>(() => ({
    name: supplier?.name ?? '',
    document: supplier?.document ?? '',
    contactName: supplier?.contactName ?? '',
    email: supplier?.email ?? '',
    phone: supplier?.phone ?? '',
    whatsapp: supplier?.whatsapp ?? '',
    paymentTerms: supplier ? formatPaymentTerms(supplier.paymentTermDays) : '0',
    leadTimeDays: supplier?.leadTimeDays === null || supplier?.leadTimeDays === undefined ? '' : String(supplier.leadTimeDays),
    minimumOrderAmount: supplier?.minimumOrderAmount ? toInputDecimal({ value: supplier.minimumOrderAmount, locale }) : '',
    notes: supplier?.notes ?? '',
    isActive: supplier?.isActive === false ? 'false' : 'true',
  }))
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({})
  const [submitError, setSubmitError] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  function change(field: keyof Form, value: string): void {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function build(): CreateSupplierInput | undefined {
    const terms = parsePaymentTerms(form.paymentTerms)
    const minimum = form.minimumOrderAmount.trim() === '' ? null : fromInputDecimal(form.minimumOrderAmount)
    const lead = form.leadTimeDays.trim() === '' ? null : Number(form.leadTimeDays)
    const next: Partial<Record<keyof Form, string>> = {}
    if (terms === null) next.paymentTerms = messages.paymentTermsHint
    if (minimum === undefined) next.minimumOrderAmount = messages.invalidNumber
    if (lead !== null && (!Number.isInteger(lead) || lead < 0)) next.leadTimeDays = messages.invalidNumber
    const input: CreateSupplierInput = {
      name: form.name,
      document: form.document,
      contactName: form.contactName,
      email: form.email,
      phone: form.phone,
      whatsapp: form.whatsapp,
      paymentTermDays: terms ?? [],
      leadTimeDays: lead,
      minimumOrderAmount: minimum ?? null,
      notes: form.notes,
      isActive: form.isActive === 'true',
    }
    const result = createSupplierSchema.safeParse(input)
    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0] as keyof Form
        next[field] ??= field === 'name' ? messages.requiredField : messages.invalidNumber
      }
    }
    if (Object.keys(next).length > 0) {
      setErrors(next)
      return undefined
    }
    return input
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    const input = build()
    if (!input) return
    setIsSaving(true)
    setSubmitError(undefined)
    try {
      const saved = supplier ? await api.updateSupplier?.(supplier.id, input) : await api.createSupplier?.(input)
      if (saved) onSaved(saved)
    } catch (error) {
      if (readErrorCode(error) === PURCHASE_ERROR_CODES.SUPPLIER_DOCUMENT_TAKEN) {
        setErrors((current) => ({ ...current, document: messages.documentTaken }))
      } else setSubmitError(messages.genericError)
    } finally {
      setIsSaving(false)
    }
  }

  const text = (field: TextField, label: string, extra: { readonly maxLength: number; readonly inputMode?: 'email' | 'tel' | 'text' | 'decimal' | 'numeric'; readonly hint?: string }) => (
    <Field id={`apu-supplier-${field}`} label={label} {...(extra.hint ? { hint: extra.hint } : {})} {...(errors[field] ? { error: errors[field] as string } : {})}>
      {(aria) => (
        <input id={`apu-supplier-${field}`} className="arc-input" value={form[field]} maxLength={extra.maxLength} inputMode={extra.inputMode ?? 'text'} onChange={(event) => change(field, event.target.value)} {...aria} />
      )}
    </Field>
  )

  return (
    <div className="arc-root arc-scrim" onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <form className="arc-dialog apu-dialog" role="dialog" aria-modal="true" aria-labelledby="apu-supplier-title" onSubmit={handleSubmit} noValidate>
        <h2 className="arc-title" id="apu-supplier-title">
          {supplier ? messages.editSupplier : messages.newSupplier}
        </h2>
        <div className="arc-grid">
          {text('name', messages.supplierName, { maxLength: 160 })}
          {text('document', messages.supplierDocument, { maxLength: 30 })}
          {text('contactName', messages.supplierContact, { maxLength: 120 })}
          {text('email', messages.supplierEmail, { maxLength: 254, inputMode: 'email' })}
          {text('phone', messages.supplierPhone, { maxLength: 30, inputMode: 'tel' })}
          {text('whatsapp', messages.supplierWhatsapp, { maxLength: 30, inputMode: 'tel' })}
          {text('paymentTerms', messages.paymentTerms, { maxLength: 60, hint: messages.paymentTermsHint })}
          {text('leadTimeDays', messages.supplierLeadTime, { maxLength: 3, inputMode: 'numeric' })}
          {text('minimumOrderAmount', messages.supplierMinimumOrder, { maxLength: 16, inputMode: 'decimal' })}
          <SelectField
            id="apu-supplier-active"
            label={messages.columnStatus}
            value={form.isActive}
            options={[
              { id: 'true', label: messages.supplierActive },
              { id: 'false', label: messages.supplierInactive },
            ]}
            onChange={(value) => change('isActive', value)}
          />
        </div>
        <Field id="apu-supplier-notes" label={messages.notes}>
          {(aria) => <textarea id="apu-supplier-notes" className="arc-input arc-textarea" value={form.notes} maxLength={1000} onChange={(event) => change('notes', event.target.value)} {...aria} />}
        </Field>
        {submitError ? (
          <p className="arc-error" role="alert">
            {submitError}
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

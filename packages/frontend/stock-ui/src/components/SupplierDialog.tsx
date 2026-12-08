/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Criar e editar fornecedor. A validação é a do contrato (a mesma do servidor); o erro de cada campo aparece nele.
 */

import { Field, readErrorCode, SelectField } from '@adatechnology/recipes-ui'
import {
  createSupplierSchema,
  STOCK_ERROR_CODES,
  type CreateSupplierInput,
  type Supplier,
} from '@adatechnology/stock-contracts'
import { useState, type FormEvent } from 'react'

import { useStockApi, useStockText } from '../providers/StockProvider'

type Form = {
  name: string
  document: string
  contactName: string
  email: string
  phone: string
  notes: string
  isActive: 'true' | 'false'
}
type FormErrors = Partial<Record<keyof Form, string>>

export type SupplierDialogProps = {
  readonly supplier?: Supplier
  readonly onSaved: (supplier: Supplier) => void
  readonly onCancel: () => void
}

function initialForm(supplier: Supplier | undefined): Form {
  return {
    name: supplier?.name ?? '',
    document: supplier?.document ?? '',
    contactName: supplier?.contactName ?? '',
    email: supplier?.email ?? '',
    phone: supplier?.phone ?? '',
    notes: supplier?.notes ?? '',
    isActive: supplier?.isActive === false ? 'false' : 'true',
  }
}

export function SupplierDialog({ supplier, onSaved, onCancel }: SupplierDialogProps) {
  const api = useStockApi()
  const { messages } = useStockText()
  const [form, setForm] = useState<Form>(() => initialForm(supplier))
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitError, setSubmitError] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)
  const fieldMessages: Partial<Record<keyof Form, string>> = {
    name: messages.requiredField,
    document: messages.invalidDocument,
    email: messages.invalidEmail,
    phone: messages.invalidPhone,
  }

  function change(field: keyof Form, value: string): void {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
  }

  function validate(): CreateSupplierInput | undefined {
    const input: CreateSupplierInput = { ...form, isActive: form.isActive === 'true' }
    const result = createSupplierSchema.safeParse(input)
    if (result.success) return input
    const next: FormErrors = {}
    for (const issue of result.error.issues) {
      const field = issue.path[0] as keyof Form
      next[field] = fieldMessages[field] ?? messages.genericError
    }
    setErrors(next)
    return undefined
  }

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault()
    const input = validate()
    if (!input) return
    setIsSaving(true)
    setSubmitError(undefined)
    try {
      const saved =
        supplier && api.updateSupplier
          ? await api.updateSupplier(supplier.id, input)
          : await api.createSupplier?.(input)
      if (saved) onSaved(saved)
    } catch (error) {
      const taken = readErrorCode(error) === STOCK_ERROR_CODES.SUPPLIER_DOCUMENT_TAKEN
      if (taken) setErrors((current) => ({ ...current, document: messages.documentTaken }))
      else setSubmitError(messages.genericError)
    } finally {
      setIsSaving(false)
    }
  }

  const text = (
    field: Exclude<keyof Form, 'isActive' | 'notes'>,
    label: string,
    extra: { inputMode?: 'email' | 'tel' | 'text'; maxLength: number },
  ) => (
    <Field id={`ast-supplier-${field}`} label={label} {...(errors[field] ? { error: errors[field] as string } : {})}>
      {(aria) => (
        <input
          id={`ast-supplier-${field}`}
          className="arc-input"
          value={form[field]}
          maxLength={extra.maxLength}
          inputMode={extra.inputMode ?? 'text'}
          onChange={(event) => change(field, event.target.value)}
          {...aria}
        />
      )}
    </Field>
  )

  return (
    <div className="arc-root arc-scrim" onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <form
        className="arc-dialog ast-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ast-supplier-title"
        onSubmit={handleSubmit}
        noValidate
      >
        <h2 className="arc-title" id="ast-supplier-title">
          {supplier ? messages.editSupplier : messages.newSupplier}
        </h2>
        <div className="arc-grid">
          {text('name', messages.supplierName, { maxLength: 160 })}
          {text('document', messages.supplierDocument, { maxLength: 30 })}
          {text('contactName', messages.supplierContact, { maxLength: 120 })}
          {text('email', messages.supplierEmail, { maxLength: 254, inputMode: 'email' })}
          {text('phone', messages.supplierPhone, { maxLength: 30, inputMode: 'tel' })}
          <SelectField
            id="ast-supplier-active"
            label={messages.columnStatus}
            value={form.isActive}
            options={[
              { id: 'true', label: messages.supplierActive },
              { id: 'false', label: messages.supplierInactive },
            ]}
            onChange={(value) => change('isActive', value)}
          />
        </div>
        <Field id="ast-supplier-notes" label={messages.supplierNotes}>
          {(aria) => (
            <textarea
              id="ast-supplier-notes"
              className="arc-input arc-textarea"
              value={form.notes}
              maxLength={1000}
              onChange={(event) => change('notes', event.target.value)}
              {...aria}
            />
          )}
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

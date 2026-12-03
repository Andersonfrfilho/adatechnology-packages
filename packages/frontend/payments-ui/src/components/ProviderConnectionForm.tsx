/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Conexão da conta do provedor. Os campos vêm da configuração do host; campo secreto nunca volta
 * preenchido: mostra "Configurado" e só é enviado se a pessoa digitar um valor novo.
 */

import { CheckCircle2, XCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { describeError } from '../lib/apiError'
import { usePaymentsText } from '../providers/PaymentsProvider'
import { Pill, PILL_TONE } from './Pill'
import { TextControl } from './formControls'

export type ProviderFieldConfig = {
  readonly key: string
  readonly label: string
  readonly isSecret?: boolean
  readonly isRequired?: boolean
  readonly hint?: string
  readonly placeholder?: string
  /** Só para campo secreto: já existe valor guardado no servidor (o valor em si nunca vem). */
  readonly isConfigured?: boolean
}

export type ProviderConnectionTestResult = { readonly isOk: boolean; readonly message?: string }

export type ProviderConnectionFormProps = {
  readonly providerName: string
  readonly isConnected?: boolean
  readonly fields: readonly ProviderFieldConfig[]
  /** Valores atuais dos campos que não são secretos. */
  readonly initialValues?: Readonly<Record<string, string>>
  /** Recebe os campos de texto e SÓ os secretos digitados agora. */
  readonly onSave: (values: Readonly<Record<string, string>>) => Promise<void>
  /** Mesmo formato do `onSave`. Ausente: sem o botão de testar. */
  readonly onTest?: (values: Readonly<Record<string, string>>) => Promise<ProviderConnectionTestResult>
}

type Feedback = { readonly kind: 'saved' | 'saveError' | 'testOk' | 'testFailed' | 'testing'; readonly detail?: string }

export function ProviderConnectionForm(props: ProviderConnectionFormProps) {
  const { messages, format } = usePaymentsText()
  // Valor de campo secreto nunca entra no estado, mesmo que o host o mande por engano.
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(props.initialValues ?? {}).filter(
        ([key]) => !props.fields.find((field) => field.key === key)?.isSecret,
      ),
    ),
  )
  const [configuredKeys, setConfiguredKeys] = useState<ReadonlySet<string>>(
    () => new Set(props.fields.filter((field) => field.isSecret && field.isConfigured).map((field) => field.key)),
  )
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set())
  const [feedback, setFeedback] = useState<Feedback>()
  const [isBusy, setIsBusy] = useState(false)

  function payload(): Record<string, string> {
    const result: Record<string, string> = {}
    for (const field of props.fields) {
      const value = (values[field.key] ?? '').trim()
      if (field.isSecret ? value !== '' : true) result[field.key] = value
    }
    return result
  }

  function findMissing(): ReadonlySet<string> {
    return new Set(
      props.fields
        .filter(
          (field) => field.isRequired && (values[field.key] ?? '').trim() === '' && !configuredKeys.has(field.key),
        )
        .map((field) => field.key),
    )
  }

  async function handleSave(event: FormEvent): Promise<void> {
    event.preventDefault()
    const required = findMissing()
    setMissing(required)
    if (required.size > 0) return
    setIsBusy(true)
    try {
      await props.onSave(payload())
      setConfiguredKeys(
        new Set([...configuredKeys, ...props.fields.filter((f) => f.isSecret && values[f.key]).map((f) => f.key)]),
      )
      setValues((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([key]) => !props.fields.find((f) => f.key === key)?.isSecret),
        ),
      )
      setFeedback({ kind: 'saved' })
    } catch (error) {
      setFeedback({ kind: 'saveError', detail: describeError(messages, error) })
    } finally {
      setIsBusy(false)
    }
  }

  async function handleTest(): Promise<void> {
    if (!props.onTest) return
    setFeedback({ kind: 'testing' })
    setIsBusy(true)
    try {
      const result = await props.onTest(payload())
      setFeedback({
        kind: result.isOk ? 'testOk' : 'testFailed',
        ...(result.message ? { detail: result.message } : {}),
      })
    } catch (error) {
      setFeedback({ kind: 'testFailed', detail: describeError(messages, error) })
    } finally {
      setIsBusy(false)
    }
  }

  const feedbackText = {
    saved: messages.providerSaved,
    saveError: messages.providerSaveError,
    testOk: messages.providerTestOk,
    testFailed: messages.providerTestFailed,
    testing: messages.providerTesting,
  }

  return (
    <form className="apy-root apy-form apy-provider" onSubmit={(event) => void handleSave(event)} noValidate>
      <div className="apy-detail-head">
        <h2 className="apy-title">{format('providerFormTitle', { provider: props.providerName })}</h2>
        <Pill
          tone={props.isConnected ? PILL_TONE.APPROVED : PILL_TONE.MUTED}
          label={props.isConnected ? messages.providerConnected : messages.providerNotConnected}
        />
      </div>
      <div className="apy-grid">
        {props.fields.map((field) => {
          const isConfigured = Boolean(field.isSecret) && configuredKeys.has(field.key)
          return (
            <div key={field.key} className="apy-provider-field">
              <TextControl
                id={`apy-provider-${field.key}`}
                label={field.label}
                value={values[field.key] ?? ''}
                isSecret={Boolean(field.isSecret)}
                onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
                {...(isConfigured
                  ? { placeholder: messages.providerSecretPlaceholder, hint: messages.providerSecretKeep }
                  : field.hint
                    ? { hint: field.hint }
                    : {})}
                {...(!isConfigured && field.placeholder ? { placeholder: field.placeholder } : {})}
                {...(missing.has(field.key) ? { error: format('providerFieldRequired', { field: field.label }) } : {})}
              />
              {isConfigured ? <Pill tone={PILL_TONE.APPROVED} label={messages.providerConfigured} /> : null}
            </div>
          )
        })}
      </div>
      {feedback ? (
        <p
          role={feedback.kind === 'saveError' || feedback.kind === 'testFailed' ? 'alert' : 'status'}
          className={`apy-status apy-status--${feedback.kind === 'saved' || feedback.kind === 'testOk' ? 'success' : feedback.kind === 'testing' ? 'neutral' : 'error'}`}
        >
          {feedback.kind === 'testOk' || feedback.kind === 'saved' ? (
            <CheckCircle2 aria-hidden="true" className="apy-icon" />
          ) : null}
          {feedback.kind === 'testFailed' || feedback.kind === 'saveError' ? (
            <XCircle aria-hidden="true" className="apy-icon" />
          ) : null}
          <span>
            {feedbackText[feedback.kind]}
            {feedback.detail ? ` ${feedback.detail}` : ''}
          </span>
        </p>
      ) : null}
      <div className="apy-form-actions">
        {props.onTest ? (
          <button
            type="button"
            className="apy-button apy-button--ghost"
            disabled={isBusy}
            onClick={() => void handleTest()}
          >
            {messages.providerTest}
          </button>
        ) : null}
        <button type="submit" className="apy-button" disabled={isBusy}>
          {messages.providerSave}
        </button>
      </div>
    </form>
  )
}

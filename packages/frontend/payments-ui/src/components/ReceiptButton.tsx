/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Comprovante do balcão: a URL assinada vem do host (`getReceiptUrl`), pedida só no clique, porque
 * vive pouco e o arquivo mora em bucket privado. Sem o método, a tela só avisa que há comprovante.
 */

import { useState } from 'react'

import { describeError } from '../lib/apiError'
import { usePaymentsContext, usePaymentsText } from '../providers/PaymentsProvider'

export function ReceiptButton({ chargeId }: { readonly chargeId: string }) {
  const { adminApi } = usePaymentsContext()
  const { messages } = usePaymentsText()
  const [isBusy, setIsBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string>()
  const getReceiptUrl = adminApi?.getReceiptUrl

  if (!getReceiptUrl) return <p className="apy-hint">{messages.deskReceiptLink}</p>

  async function handleOpen(): Promise<void> {
    if (!getReceiptUrl || isBusy) return
    setIsBusy(true)
    setErrorMessage(undefined)
    try {
      const url = await getReceiptUrl(chargeId)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (error) {
      setErrorMessage(describeError(messages, error))
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <div className="apy-stack">
      <button
        type="button"
        className="apy-button apy-button--ghost"
        disabled={isBusy}
        onClick={() => void handleOpen()}
      >
        {messages.deskReceiptView}
      </button>
      {errorMessage ? (
        <p className="apy-error" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  )
}

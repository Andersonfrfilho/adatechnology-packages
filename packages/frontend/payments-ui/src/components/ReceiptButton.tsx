/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Comprovante do balcão: a URL assinada vem do host (`getReceiptUrl`), pedida só no clique, porque
 * vive pouco e o arquivo mora em bucket privado. Sem o método, a tela só avisa que há comprovante.
 */

import { useState } from 'react'

import { describeError } from '../lib/apiError'
import { usePaymentsContext, usePaymentsText } from '../providers/PaymentsProvider'

function isWebUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

export function ReceiptButton({ chargeId }: { readonly chargeId: string }) {
  const { adminApi } = usePaymentsContext()
  const { messages } = usePaymentsText()
  const [isBusy, setIsBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string>()
  const [blockedUrl, setBlockedUrl] = useState<string>()
  const getReceiptUrl = adminApi?.getReceiptUrl

  if (!getReceiptUrl) return <p className="apy-hint">{messages.deskReceiptLink}</p>

  async function handleOpen(): Promise<void> {
    if (!getReceiptUrl || isBusy) return
    setIsBusy(true)
    setErrorMessage(undefined)
    setBlockedUrl(undefined)
    // A aba abre ainda dentro do clique: depois do await o Safari bloqueia o popup.
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    try {
      const url = await getReceiptUrl(chargeId)
      if (!isWebUrl(url)) throw new Error('receipt url is not http(s)')
      if (tab && !tab.closed) tab.location.href = url
      else setBlockedUrl(url)
    } catch (error) {
      tab?.close()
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
      {blockedUrl ? (
        <a className="apy-link" href={blockedUrl} target="_blank" rel="noopener noreferrer">
          {messages.deskReceiptView}
        </a>
      ) : null}
      {errorMessage ? (
        <p className="apy-error" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  )
}

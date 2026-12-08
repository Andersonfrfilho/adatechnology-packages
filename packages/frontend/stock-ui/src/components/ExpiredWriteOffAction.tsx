/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Baixar lote vencido como perda (`expired`): um lote, ou todos os vencidos da empresa. Sempre com confirmação; a
 * API é idempotente, então clique duplo não baixa duas vezes.
 */

import { ConfirmDialog, Feedback, readErrorCode } from '@adatechnology/recipes-ui'
import { STOCK_ERROR_CODES } from '@adatechnology/stock-contracts'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'

import { useStockApi, useStockText } from '../providers/StockProvider'

export type ExpiredWriteOffActionProps = {
  /** Ausente: todos os vencidos da empresa. */
  readonly batchId?: string
  readonly onDone?: () => void
}

export function ExpiredWriteOffAction({ batchId, onDone }: ExpiredWriteOffActionProps) {
  const api = useStockApi()
  const { messages, format } = useStockText()
  const [isConfirming, setIsConfirming] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string }>()
  if (!api.writeOffExpired) return null
  const writeOffExpired = api.writeOffExpired
  const label = batchId ? messages.writeOff : messages.writeOffAll

  async function handleConfirm(): Promise<void> {
    setIsConfirming(false)
    try {
      const result = await writeOffExpired(batchId ? { batchId } : {})
      const count = result.writtenOff.length
      setFeedback({
        kind: 'success',
        message: count === 0 ? messages.nothingToWriteOff : format('writtenOff', { count }),
      })
      onDone?.()
    } catch (error) {
      const notExpired = readErrorCode(error) === STOCK_ERROR_CODES.BATCH_NOT_EXPIRED
      setFeedback({ kind: 'error', message: notExpired ? messages.notExpired : messages.genericError })
    }
  }

  return (
    <>
      <button
        type="button"
        className={batchId ? 'arc-icon-button' : 'arc-button arc-button--ghost'}
        aria-label={label}
        title={label}
        onClick={() => setIsConfirming(true)}
      >
        <Trash2 aria-hidden="true" className="arc-icon" />
        {batchId ? null : <span>{label}</span>}
      </button>
      <Feedback feedback={feedback} />
      {isConfirming ? (
        <ConfirmDialog
          message={batchId ? messages.writeOffConfirm : messages.writeOffAllConfirm}
          confirmLabel={label}
          isDanger
          onConfirm={() => void handleConfirm()}
          onCancel={() => setIsConfirming(false)}
        />
      ) : null}
    </>
  )
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Envio ao fornecedor: o texto pronto à vista, o canal que o host ligou (WhatsApp, e-mail) ou copiar e marcar
 * como enviado.
 */

import { readErrorCode, useAsyncResource } from '@adatechnology/recipes-ui'
import { PURCHASE_ERROR_CODES, type DispatchChannel, type PurchaseOrder } from '@adatechnology/purchase-contracts'
import { Copy, Send } from 'lucide-react'
import { useState } from 'react'

import { usePurchaseApi, usePurchaseText } from '../providers/PurchaseProvider'

export type SendOrderDialogProps = {
  readonly order: PurchaseOrder
  /** Canais que o host ligou (`capabilities.dispatchChannels`); `manual` está sempre disponível. */
  readonly channels: readonly DispatchChannel[]
  readonly onSent: (order: PurchaseOrder) => void
  readonly onCancel: () => void
}

export function SendOrderDialog({ order, channels, onSent, onCancel }: SendOrderDialogProps) {
  const api = usePurchaseApi()
  const { messages, format } = usePurchaseText()
  const [withPrices, setWithPrices] = useState(false)
  const [feedback, setFeedback] = useState<string>()
  const [isSending, setIsSending] = useState(false)
  const text = useAsyncResource(
    () => (api.getOrderMessage ? api.getOrderMessage(order.id, { withPrices }) : Promise.resolve({ text: '' })),
    `${order.id}:${withPrices}`,
  )
  const available = channels.filter((channel) => channel !== 'manual')

  async function send(channel: DispatchChannel): Promise<void> {
    if (!api.sendOrder) return
    setIsSending(true)
    setFeedback(undefined)
    try {
      onSent(await api.sendOrder(order.id, { channel, withPrices }))
    } catch (error) {
      setFeedback(
        readErrorCode(error) === PURCHASE_ERROR_CODES.DISPATCH_UNAVAILABLE ? messages.dispatchUnavailable : messages.genericError,
      )
    } finally {
      setIsSending(false)
    }
  }

  async function copy(): Promise<void> {
    if (!text.data?.text) return
    try {
      await navigator.clipboard.writeText(text.data.text)
      setFeedback(messages.copied)
    } catch {
      setFeedback(messages.genericError)
    }
  }

  return (
    <div className="arc-root arc-scrim" onClick={(event) => event.target === event.currentTarget && onCancel()}>
      <div className="arc-dialog apu-dialog" role="dialog" aria-modal="true" aria-labelledby="apu-send-title">
        <h2 className="arc-title" id="apu-send-title">
          {`${messages.sendTitle} · ${format('orderTitle', { number: order.number })}`}
        </h2>
        <label className="apu-check">
          <input type="checkbox" checked={withPrices} onChange={(event) => setWithPrices(event.target.checked)} />
          {messages.withPrices}
        </label>
        <pre className="apu-message" aria-live="polite">
          {text.isLoading ? messages.loading : (text.data?.text ?? '')}
        </pre>
        {feedback ? (
          <p className="arc-hint" role="status">
            {feedback}
          </p>
        ) : null}
        <div className="arc-form-actions">
          <button type="button" className="arc-button arc-button--ghost" onClick={onCancel}>
            {messages.close}
          </button>
          {api.getOrderMessage ? (
            <button type="button" className="arc-button arc-button--ghost" onClick={() => void copy()}>
              <Copy aria-hidden size={16} /> {messages.copyText}
            </button>
          ) : null}
          {api.sendOrder ? (
            <button type="button" className="arc-button arc-button--ghost" disabled={isSending} onClick={() => void send('manual')}>
              {messages.markSent}
            </button>
          ) : null}
          {api.sendOrder
            ? available.map((channel) => (
                <button key={channel} type="button" className="arc-button" disabled={isSending} onClick={() => void send(channel)}>
                  <Send aria-hidden size={16} /> {messages[`channel_${channel}`]}
                </button>
              ))
            : null}
        </div>
      </div>
    </div>
  )
}

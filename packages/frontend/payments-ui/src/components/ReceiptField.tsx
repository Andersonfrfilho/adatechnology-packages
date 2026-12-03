/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Anexo do comprovante sem o controle de arquivo do navegador (que aparece em inglês): botão do
 * pacote, nome do arquivo e remoção. O envio para o bucket é do host (`uploadReceipt`).
 */

import { Paperclip, Trash2 } from 'lucide-react'
import { useId, useRef, useState, type ChangeEvent } from 'react'

import { usePaymentsText } from '../providers/PaymentsProvider'

export type ReceiptFieldProps = {
  readonly upload: (file: File) => Promise<{ readonly objectKey: string }>
  readonly objectKey: string | undefined
  readonly onChange: (objectKey: string | undefined) => void
}

export function ReceiptField({ upload, objectKey, onChange }: ReceiptFieldProps) {
  const { messages } = usePaymentsText()
  const id = useId().replace(/:/g, '')
  const inputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string>()
  const [isUploading, setIsUploading] = useState(false)
  const [hasError, setHasError] = useState(false)

  async function handleFile(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setIsUploading(true)
    setHasError(false)
    try {
      const result = await upload(file)
      setFileName(file.name)
      onChange(result.objectKey)
    } catch {
      setHasError(true)
    } finally {
      setIsUploading(false)
    }
  }

  function handleRemove(): void {
    setFileName(undefined)
    onChange(undefined)
  }

  return (
    <div className="apy-field" data-field="receipt">
      <span className="apy-label" id={`${id}-label`}>
        {messages.deskReceipt}
      </span>
      <input
        ref={inputRef}
        id={id}
        type="file"
        className="apy-visually-hidden"
        tabIndex={-1}
        aria-labelledby={`${id}-label`}
        onChange={(event) => void handleFile(event)}
      />
      <div className="apy-receipt-row">
        <button
          type="button"
          className="apy-button apy-button--ghost"
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
        >
          <Paperclip aria-hidden="true" className="apy-icon" />
          <span>{objectKey ? messages.deskReceiptReplace : messages.deskReceiptChoose}</span>
        </button>
        <span className="apy-receipt-name">
          {isUploading ? messages.deskReceiptUploading : (fileName ?? messages.deskReceiptNone)}
        </span>
        {objectKey ? (
          <button
            type="button"
            className="apy-icon-button"
            aria-label={messages.deskReceiptRemove}
            onClick={handleRemove}
          >
            <Trash2 aria-hidden="true" className="apy-icon" />
          </button>
        ) : null}
      </div>
      {hasError ? (
        <p className="apy-error" role="alert">
          {messages.deskReceiptError}
        </p>
      ) : null}
    </div>
  )
}

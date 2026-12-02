/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * "Inserir fotos": várias de uma vez (escolher, arrastar ou colar), com descrição, legenda e ordem.
 * Cada foto é reduzida no navegador e enviada; só quando todas ficam prontas o Markdown é inserido.
 */

import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react'

import { usePhotoBatch, type PhotoItem } from '../hooks/usePhotoBatch'
import type { UploadImageResult } from '../hooks/usePostEditor'
import type { PhotoMarkdownItem } from '../lib/photoMarkdown'
import { interpolate } from '../locales'
import { useContentText } from '../providers/ContentProvider'
import { FilePicker } from './FilePicker'
import { PhotoRow } from './PhotoRow'

export const DEFAULT_MAX_PHOTOS = 12

export type PhotoInsertDialogProps = {
  /** Fotos que ainda cabem no post (teto configurado menos as que o corpo já tem). */
  readonly maxPhotos?: number
  readonly onUpload: (file: File) => Promise<UploadImageResult>
  readonly onInsert: (photos: readonly PhotoMarkdownItem[]) => void
  readonly onClose: () => void
}

function pickImages(files: Iterable<File>): { readonly images: File[]; readonly rejected: File[] } {
  const images: File[] = []
  const rejected: File[] = []
  for (const file of files) (file.type.startsWith('image/') ? images : rejected).push(file)
  return { images, rejected }
}

function toMarkdownItems(items: readonly PhotoItem[]): PhotoMarkdownItem[] {
  return items.map(({ url, alt, caption }) => ({ url, alt, caption }))
}

export function PhotoInsertDialog({
  maxPhotos = DEFAULT_MAX_PHOTOS,
  onUpload,
  onInsert,
  onClose,
}: PhotoInsertDialogProps) {
  const { messages } = useContentText()
  const [notice, setNotice] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const batch = usePhotoBatch({ maxImages: maxPhotos, onUpload, onAllDone: (done) => onInsert(toMarkdownItems(done)) })
  const { items, isRunning } = batch

  useEffect(() => rootRef.current?.focus(), [])

  function receive(files: Iterable<File>): void {
    const { images, rejected } = pickImages(files)
    const overflow = batch.addFiles(images)
    const lines = rejected.map((file) => interpolate(messages.photoNotImage, { name: file.name }))
    if (overflow > 0) lines.push(interpolate(messages.photoLimitReached, { max: maxPhotos, count: overflow }))
    setNotice(lines.join(' '))
  }

  function handleDrop(event: DragEvent): void {
    event.preventDefault()
    setIsDragging(false)
    if (!isRunning) receive(Array.from(event.dataTransfer.files))
  }

  function handlePaste(event: ClipboardEvent): void {
    const files = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith('image/'))
    if (files.length === 0 || isRunning) return
    event.preventDefault()
    receive(files)
  }

  function handleKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && !isRunning) {
      event.stopPropagation()
      onClose()
    }
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault()
  }

  const actions = {
    onChange: batch.patch,
    onRemove: batch.remove,
    onMove: batch.move,
    onRetry: (id: string) => void batch.start([id]),
  }

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={`adc-popover adc-photo-dialog${isDragging ? ' adc-photo-dialog--dragging' : ''}`}
      role="dialog"
      aria-label={messages.photoDialogTitle}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
      onDragOver={(event) => {
        event.preventDefault()
        setIsDragging(true)
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <FilePicker
        labels={{ button: messages.photoPickButton, empty: messages.photoDropHint }}
        accept="image/*"
        isBusy={isRunning}
        isMultiple
        onPick={receive}
      />
      <p className="adc-hint">{interpolate(messages.photoCount, { count: items.length, max: maxPhotos })}</p>
      <p className="adc-error" role="alert" hidden={!notice}>
        {notice}
      </p>
      <ol className="adc-photo-list">
        {items.map((item, index) => (
          <PhotoRow
            key={item.id}
            item={item}
            placement={{ position: index + 1, total: items.length }}
            isLocked={isRunning}
            actions={actions}
          />
        ))}
      </ol>
      <div className="adc-insert-actions">
        <button type="button" className="adc-button adc-button--ghost" disabled={isRunning} onClick={onClose}>
          {messages.dialogCancel}
        </button>
        <button
          type="button"
          className="adc-button adc-button--primary"
          disabled={isRunning || items.length === 0}
          onClick={() => void batch.start()}
        >
          {isRunning ? messages.photoSending : messages.dialogInsert}
        </button>
      </div>
    </div>
  )
}

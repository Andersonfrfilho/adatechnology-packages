/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Uma foto da lista do diálogo: miniatura, descrição, legenda, ordem, remoção e estado do envio.
 */

import { ArrowDown, ArrowUp, RotateCw, X } from 'lucide-react'
import { useId } from 'react'

import type { PhotoItem } from '../hooks/usePhotoBatch'
import { interpolate, type ContentMessages } from '../locales'
import { useContentText } from '../providers/ContentProvider'

export type PhotoRowActions = {
  readonly onChange: (id: string, changes: Partial<PhotoItem>) => void
  readonly onRemove: (id: string) => void
  readonly onMove: (id: string, offset: -1 | 1) => void
  readonly onRetry: (id: string) => void
}

export type PhotoRowProps = {
  readonly item: PhotoItem
  readonly placement: { readonly position: number; readonly total: number }
  readonly isLocked: boolean
  readonly actions: PhotoRowActions
}

const STATUS_KEYS = {
  waiting: 'photoStatusWaiting',
  reducing: 'photoStatusReducing',
  uploading: 'photoStatusUploading',
  done: 'photoStatusDone',
  error: 'photoStatusError',
} as const satisfies Record<PhotoItem['status'], keyof ContentMessages>

export function PhotoRow({ item, placement, isLocked, actions }: PhotoRowProps) {
  const { messages } = useContentText()
  const altId = useId()
  const captionId = useId()
  const { position, total } = placement
  const label = interpolate(messages.photoItemLabel, { position })
  const hasMissingAlt = item.alt.trim() === ''

  return (
    <li className="adc-photo-row" aria-label={label}>
      <img className="adc-photo-thumb" src={item.previewUrl} alt="" />
      <div className="adc-photo-fields">
        <div className="adc-field">
          <label htmlFor={altId}>{messages.photoAltLabel}</label>
          <input
            id={altId}
            type="text"
            value={item.alt}
            disabled={isLocked}
            onChange={(event) => actions.onChange(item.id, { alt: event.target.value })}
          />
          {hasMissingAlt && <span className="adc-hint">{messages.photoAltWarning}</span>}
        </div>
        <div className="adc-field">
          <label htmlFor={captionId}>{messages.photoCaptionLabel}</label>
          <input
            id={captionId}
            type="text"
            value={item.caption}
            disabled={isLocked}
            onChange={(event) => actions.onChange(item.id, { caption: event.target.value })}
          />
        </div>
        <p className={`adc-photo-status adc-photo-status--${item.status}`} role="status">
          {messages[STATUS_KEYS[item.status]]}
          {item.errorKey ? `: ${messages[item.errorKey]}` : ''}
        </p>
      </div>
      <div className="adc-photo-actions">
        <button
          type="button"
          className="adc-button adc-button--icon adc-button--compact"
          aria-label={`${messages.photoMoveUp} (${label})`}
          disabled={isLocked || position === 1}
          onClick={() => actions.onMove(item.id, -1)}
        >
          <ArrowUp aria-hidden="true" className="adc-icon" />
        </button>
        <button
          type="button"
          className="adc-button adc-button--icon adc-button--compact"
          aria-label={`${messages.photoMoveDown} (${label})`}
          disabled={isLocked || position === total}
          onClick={() => actions.onMove(item.id, 1)}
        >
          <ArrowDown aria-hidden="true" className="adc-icon" />
        </button>
        <button
          type="button"
          className="adc-button adc-button--icon adc-button--compact adc-button--danger"
          aria-label={`${messages.photoRemove} (${label})`}
          disabled={isLocked}
          onClick={() => actions.onRemove(item.id)}
        >
          <X aria-hidden="true" className="adc-icon" />
        </button>
        {item.status === 'error' && (
          <button
            type="button"
            className="adc-button adc-button--compact"
            disabled={isLocked}
            onClick={() => actions.onRetry(item.id)}
          >
            <RotateCw aria-hidden="true" className="adc-icon" />
            {messages.photoRetry}
          </button>
        )}
      </div>
    </li>
  )
}

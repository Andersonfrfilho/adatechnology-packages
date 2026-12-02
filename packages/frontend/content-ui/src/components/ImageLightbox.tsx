/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Visualizador em tela cheia das fotos do corpo do post. Sem portal: segue o `ActionDialog`, que
 * também é um `position: fixed` no lugar onde foi montado.
 */

import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type RefObject, type TouchEvent } from 'react'

import { resolveSwipeDirection, stepImageIndex, type ViewerImage } from '../lib/imageGallery'
import { resolveFocusWrap, resolveLightboxKey } from '../lib/lightboxKeyboard'
import { useOptionalContentText } from '../providers/ContentProvider'
import { Tooltip } from './Tooltip'

export type ImageLightboxProps = {
  readonly images: readonly ViewerImage[]
  readonly initialIndex: number
  /** Quem abriu (a foto clicada): recebe o foco ao fechar. Não se lê `document.activeElement`, que no Safari não é o botão. */
  readonly opener?: HTMLElement | null
  readonly onClose: () => void
}

const SCROLL_LOCK_CLASS = 'adc-scroll-locked'
const FOCUSABLE_SELECTOR = 'button:not([disabled])'

function useLightboxLifecycle(params: {
  readonly dialogRef: RefObject<HTMLDivElement | null>
  readonly opener: HTMLElement | null | undefined
  readonly onKey: (event: globalThis.KeyboardEvent) => void
}): void {
  const { dialogRef, opener, onKey } = params
  const onKeyRef = useRef(onKey)
  onKeyRef.current = onKey

  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent): void => onKeyRef.current(event)
    // No `document`: Escape e setas valem mesmo depois de clicar dentro do diálogo ou no fundo.
    document.addEventListener('keydown', listener)
    document.body.classList.add(SCROLL_LOCK_CLASS)
    dialogRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => {
      document.removeEventListener('keydown', listener)
      document.body.classList.remove(SCROLL_LOCK_CLASS)
      opener?.focus()
    }
  }, [dialogRef, opener])
}

export function ImageLightbox({ images, initialIndex, opener, onClose }: ImageLightboxProps): ReactNode {
  const { messages, format } = useOptionalContentText()
  const dialogRef = useRef<HTMLDivElement>(null)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const [index, setIndex] = useState(initialIndex)
  const total = images.length
  const image = images[index]
  const position = { n: index + 1, total }

  function go(delta: number): void {
    if (total > 1) setIndex((current) => stepImageIndex(current, delta, total))
  }

  function trapFocus(event: globalThis.KeyboardEvent): void {
    const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [])
    const target = resolveFocusWrap({
      focusableCount: focusable.length,
      activeIndex: focusable.findIndex((element) => element === document.activeElement),
      isShift: event.shiftKey,
    })
    if (target === undefined) return
    event.preventDefault()
    focusable[target]?.focus()
  }

  function handleKey(event: globalThis.KeyboardEvent): void {
    const action = resolveLightboxKey(event)
    if (action === 'close') onClose()
    else if (action === 'previous') go(-1)
    else if (action === 'next') go(1)
    else if (action === 'trap') trapFocus(event)
  }

  useLightboxLifecycle({ dialogRef, opener, onKey: handleKey })

  function handleTouchStart(event: TouchEvent): void {
    const touch = event.touches[0]
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null
  }

  function handleTouchEnd(event: TouchEvent): void {
    const start = touchStart.current
    const touch = event.changedTouches[0]
    touchStart.current = null
    if (start && touch) go(resolveSwipeDirection(touch.clientX - start.x, touch.clientY - start.y))
  }

  if (!image) return null

  return (
    <div
      ref={dialogRef}
      className="adc-root adc-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={messages.imageViewer}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="adc-lightbox__bar">
        <span className="adc-lightbox__counter" aria-label={format('imagePosition', position)}>
          {format('imageCounter', position)}
        </span>
        <Tooltip text={messages.close}>
          <button
            type="button"
            data-autofocus
            className="adc-lightbox__button"
            aria-label={messages.close}
            onClick={onClose}
          >
            <X aria-hidden="true" className="adc-icon" />
          </button>
        </Tooltip>
      </div>
      <div className="adc-lightbox__stage" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        {total > 1 && (
          <Tooltip text={messages.imagePrevious}>
            <button
              type="button"
              className="adc-lightbox__button"
              aria-label={messages.imagePrevious}
              onClick={() => go(-1)}
            >
              <ChevronLeft aria-hidden="true" className="adc-icon" />
            </button>
          </Tooltip>
        )}
        <figure className="adc-lightbox__figure">
          <img src={image.src} alt={image.alt} />
          {image.caption ? <figcaption>{image.caption}</figcaption> : null}
        </figure>
        {total > 1 && (
          <Tooltip text={messages.imageNext}>
            <button
              type="button"
              className="adc-lightbox__button"
              aria-label={messages.imageNext}
              onClick={() => go(1)}
            >
              <ChevronRight aria-hidden="true" className="adc-icon" />
            </button>
          </Tooltip>
        )}
      </div>
    </div>
  )
}

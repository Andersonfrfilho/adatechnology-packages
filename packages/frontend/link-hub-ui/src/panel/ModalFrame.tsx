/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useEffect, useId, useRef, type ReactNode } from 'react'

export type ModalFrameProps = {
  readonly title: string
  readonly onClose: () => void
  readonly children: ReactNode
  readonly footer: ReactNode
  readonly size?: 'small' | 'large'
}

const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'

/** Centered dialog (full-screen sheet on phones); Escape closes, Tab stays inside, focus returns on close. */
export function ModalFrame({ title, onClose, children, footer, size = 'large' }: ModalFrameProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    return () => previous?.focus()
  }, [])

  useEffect(() => {
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') onClose()
      if (event.key !== 'Tab' || !panelRef.current) return
      const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
      const first = items[0]
      const last = items.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="alh-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`alh-modal alh-modal--${size}`}
      >
        <h2 id={titleId} className="alh-modal-title">
          {title}
        </h2>
        <div className="alh-modal-body">{children}</div>
        <div className="alh-modal-footer">{footer}</div>
      </div>
    </div>
  )
}

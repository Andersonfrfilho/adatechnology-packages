/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Dica de texto no mouse, no foco do teclado e no toque; Esc fecha. A bolha é `position: fixed`, então
 * o rolamento interno da grade não a corta, e fica dentro da viewport.
 */

import {
  cloneElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactElement,
} from 'react'

const VIEWPORT_MARGIN_PX = 8
const BUBBLE_GAP_PX = 6
const TOUCH_VISIBLE_MS = 2500

export type TooltipProps = {
  readonly text: string
  readonly wrapperClassName?: string
  readonly wrapperStyle?: CSSProperties
  /** Alvo que não recebe foco sozinho (pílula): o invólucro entra na ordem do teclado. */
  readonly isTargetFocusable?: boolean
  readonly children: ReactElement<{ 'aria-describedby'?: string }>
}

export function Tooltip({ text, wrapperClassName, wrapperStyle, isTargetFocusable = false, children }: TooltipProps) {
  const [isOpen, setIsOpen] = useState(false)
  const tooltipId = useId().replace(/:/g, '')
  const wrapperRef = useRef<HTMLSpanElement>(null)
  const bubbleRef = useRef<HTMLSpanElement>(null)
  const touchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(touchTimer.current), [])

  useEffect(() => {
    if (!isOpen) return
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [isOpen])

  useLayoutEffect(() => {
    const bubble = bubbleRef.current
    const target = wrapperRef.current
    if (!isOpen || !bubble || !target) return
    const targetRect = target.getBoundingClientRect()
    const bubbleRect = bubble.getBoundingClientRect()
    const hasRoomAbove = targetRect.top - bubbleRect.height - BUBBLE_GAP_PX >= VIEWPORT_MARGIN_PX
    const top = hasRoomAbove ? targetRect.top - bubbleRect.height - BUBBLE_GAP_PX : targetRect.bottom + BUBBLE_GAP_PX
    const centered = targetRect.left + targetRect.width / 2 - bubbleRect.width / 2
    const maxLeft = window.innerWidth - VIEWPORT_MARGIN_PX - bubbleRect.width
    bubble.style.top = `${top}px`
    bubble.style.left = `${Math.max(VIEWPORT_MARGIN_PX, Math.min(centered, maxLeft))}px`
  }, [isOpen])

  const handlePointerUp = useCallback((event: React.PointerEvent) => {
    if (event.pointerType !== 'touch') return
    setIsOpen(true)
    clearTimeout(touchTimer.current)
    touchTimer.current = setTimeout(() => setIsOpen(false), TOUCH_VISIBLE_MS)
  }, [])

  return (
    <span
      ref={wrapperRef}
      className={`rtl-tooltip${wrapperClassName ? ` ${wrapperClassName}` : ''}`}
      style={wrapperStyle}
      tabIndex={isTargetFocusable ? 0 : undefined}
      aria-describedby={isTargetFocusable ? tooltipId : undefined}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={() => setIsOpen(true)}
      onBlur={() => setIsOpen(false)}
      onPointerUp={handlePointerUp}
    >
      {isTargetFocusable ? children : cloneElement(children, { 'aria-describedby': tooltipId })}
      <span ref={bubbleRef} id={tooltipId} role="tooltip" className="rtl-tooltip-bubble" hidden={!isOpen}>
        {text}
      </span>
    </span>
  )
}

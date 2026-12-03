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
/** O foco do teclado rola a grade até o alvo; esse rolamento não pode fechar a dica recém-aberta. */
const FOCUS_SCROLL_GRACE_MS = 200

export type TooltipProps = {
  readonly text: string
  /** Texto que o alvo já anuncia sozinho; igual a `text`, o `aria-describedby` repetiria a leitura. */
  readonly labelText?: string
  /** Só abre se o primeiro filho estiver cortado (texto com reticências). */
  readonly isOnlyWhenTruncated?: boolean
  readonly wrapperClassName?: string
  readonly wrapperStyle?: CSSProperties
  /** Alvo que não recebe foco sozinho (pílula): o invólucro entra na ordem do teclado. */
  readonly isTargetFocusable?: boolean
  readonly children: ReactElement<{ 'aria-describedby'?: string }>
}

export function Tooltip({
  text,
  labelText,
  isOnlyWhenTruncated = false,
  wrapperClassName,
  wrapperStyle,
  isTargetFocusable = false,
  children,
}: TooltipProps) {
  const [isOpen, setIsOpen] = useState(false)
  const tooltipId = useId().replace(/:/g, '')
  const wrapperRef = useRef<HTMLSpanElement>(null)
  const bubbleRef = useRef<HTMLSpanElement>(null)
  const touchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(touchTimer.current), [])

  useEffect(() => {
    if (!isOpen) return
    const openedAt = Date.now()
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') setIsOpen(false)
    }
    function handleScroll(): void {
      if (Date.now() - openedAt < FOCUS_SCROLL_GRACE_MS) return
      setIsOpen(false)
    }
    document.addEventListener('keydown', handleKey)
    document.addEventListener('scroll', handleScroll, true)
    return () => {
      document.removeEventListener('keydown', handleKey)
      document.removeEventListener('scroll', handleScroll, true)
    }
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

  const open = useCallback((): void => {
    const target = wrapperRef.current?.firstElementChild
    if (isOnlyWhenTruncated && !(target && target.scrollWidth > target.clientWidth)) return
    setIsOpen(true)
  }, [isOnlyWhenTruncated])

  const handlePointerUp = useCallback(
    (event: React.PointerEvent) => {
      if (event.pointerType !== 'touch') return
      open()
      clearTimeout(touchTimer.current)
      touchTimer.current = setTimeout(() => setIsOpen(false), TOUCH_VISIBLE_MS)
    },
    [open],
  )

  const describedBy = text === labelText ? undefined : tooltipId

  return (
    <span
      ref={wrapperRef}
      className={`rtl-tooltip${wrapperClassName ? ` ${wrapperClassName}` : ''}`}
      style={wrapperStyle}
      tabIndex={isTargetFocusable ? 0 : undefined}
      aria-describedby={isTargetFocusable ? describedBy : undefined}
      onMouseEnter={open}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={open}
      onBlur={() => setIsOpen(false)}
      onPointerUp={handlePointerUp}
    >
      {isTargetFocusable || !describedBy ? children : cloneElement(children, { 'aria-describedby': describedBy })}
      <span ref={bubbleRef} id={tooltipId} role="tooltip" className="rtl-tooltip-bubble" hidden={!isOpen}>
        {text}
      </span>
    </span>
  )
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Dica de texto que abre no mouse, no foco do teclado e no toque, fecha com Esc e fica dentro da
 * viewport. `aria-describedby` vai no próprio alvo: no botão (filho focável) ou, na pílula, no invólucro focável.
 */

import {
  cloneElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
} from 'react'

const VIEWPORT_MARGIN_PX = 8
const TOUCH_VISIBLE_MS = 2500

export type TooltipProps = {
  readonly text: string
  /** Alvo que não recebe foco sozinho (pílula): o invólucro entra na ordem do teclado. */
  readonly isTargetFocusable?: boolean
  readonly children: ReactElement<{ 'aria-describedby'?: string }>
}

export function Tooltip({ text, isTargetFocusable = false, children }: TooltipProps) {
  const [isOpen, setIsOpen] = useState(false)
  const tooltipId = useId().replace(/:/g, '')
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
    if (!isOpen || !bubble) return
    bubble.style.setProperty('--apy-tooltip-shift', '0px')
    bubble.dataset['placement'] = 'top'
    const rect = bubble.getBoundingClientRect()
    if (rect.top < VIEWPORT_MARGIN_PX) bubble.dataset['placement'] = 'bottom'
    const overflowLeft = VIEWPORT_MARGIN_PX - rect.left
    const overflowRight = rect.right - (window.innerWidth - VIEWPORT_MARGIN_PX)
    const shift = overflowLeft > 0 ? overflowLeft : overflowRight > 0 ? -overflowRight : 0
    bubble.style.setProperty('--apy-tooltip-shift', `${shift}px`)
  }, [isOpen])

  const handlePointerUp = useCallback((event: React.PointerEvent) => {
    if (event.pointerType !== 'touch') return
    setIsOpen(true)
    clearTimeout(touchTimer.current)
    touchTimer.current = setTimeout(() => setIsOpen(false), TOUCH_VISIBLE_MS)
  }, [])

  return (
    <span
      className="apy-tooltip"
      tabIndex={isTargetFocusable ? 0 : undefined}
      aria-describedby={isTargetFocusable ? tooltipId : undefined}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={() => setIsOpen(true)}
      onBlur={() => setIsOpen(false)}
      onPointerUp={handlePointerUp}
    >
      {isTargetFocusable ? children : cloneElement(children, { 'aria-describedby': tooltipId })}
      <span
        ref={bubbleRef}
        id={tooltipId}
        role="tooltip"
        className={`apy-tooltip-bubble${isOpen ? ' apy-tooltip-bubble--open' : ''}`}
        hidden={!isOpen}
      >
        {text}
      </span>
    </span>
  )
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { usePaymentsText } from '../providers/PaymentsProvider'
import type { ExportFormat, ExportScope } from '../types/payments.types'

export type ExportMenuProps = {
  /** O host gera o arquivo; o menu só diz o que a pessoa pediu. */
  readonly onExport: (scope: ExportScope, format: ExportFormat) => Promise<void>
}

/** Duas escolhas sempre: a página que está na tela e todos os resultados do filtro, em CSV ou Excel. */
export function ExportMenu({ onExport }: ExportMenuProps) {
  const { messages } = usePaymentsText()
  const [isOpen, setIsOpen] = useState(false)
  const [hasError, setHasError] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const options: { scope: ExportScope; format: ExportFormat; label: string }[] = [
    { scope: 'page', format: 'csv', label: messages.exportPageCsv },
    { scope: 'page', format: 'xlsx', label: messages.exportPageXlsx },
    { scope: 'filtered', format: 'csv', label: messages.exportAllCsv },
    { scope: 'filtered', format: 'xlsx', label: messages.exportAllXlsx },
  ]

  useEffect(() => {
    if (!isOpen) return
    function handleOutside(event: MouseEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) setIsOpen(false)
    }
    function handleKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [isOpen])

  async function handleChoose(scope: ExportScope, format: ExportFormat): Promise<void> {
    setIsOpen(false)
    setHasError(false)
    try {
      await onExport(scope, format)
    } catch {
      setHasError(true)
    }
  }

  return (
    <div className="apy-menu" ref={rootRef}>
      <button
        type="button"
        className="apy-button apy-button--ghost"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((value) => !value)}
      >
        <Download aria-hidden="true" className="apy-icon" />
        <span>{messages.export}</span>
      </button>
      {isOpen ? (
        <ul className="apy-menu-list" role="menu">
          {options.map((option) => (
            <li key={`${option.scope}-${option.format}`} role="none">
              <button
                type="button"
                role="menuitem"
                className="apy-menu-item"
                onClick={() => void handleChoose(option.scope, option.format)}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {hasError ? (
        <p className="apy-error" role="alert">
          {messages.exportError}
        </p>
      ) : null}
    </div>
  )
}

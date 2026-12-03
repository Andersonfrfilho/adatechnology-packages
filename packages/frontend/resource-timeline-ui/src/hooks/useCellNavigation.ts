/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Células de criação: um só ponto de tabulação (`data-cell="linha:coluna"`). Setas movem o foco; Home e End vão ao
 * primeiro e ao último dia da linha; PageUp e PageDown trocam de período e o foco continua no mesmo recurso e dia.
 */

import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'

const ARROW_STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

export type CellNavigationPeriodHandlers = {
  readonly onPreviousPeriod: () => void
  readonly onNextPeriod: () => void
}

type PendingFocus = { readonly container: HTMLElement; readonly row: number; readonly column: number }

export type CellNavigation = {
  readonly activeCell: string
  readonly handleFocus: (event: FocusEvent<HTMLDivElement>) => void
  readonly handleKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
}

const FIRST_CELL = '0:0'

function clampCell(cell: string, rowCount: number, columnCount: number): string {
  const [row = 0, column = 0] = cell.split(':').map(Number)
  return row < rowCount && column < columnCount ? cell : FIRST_CELL
}

/** A célula ativa some quando a grade encolhe (mês para semana): volta para 0:0 em vez de zerar os pontos de tabulação. */
export function useCellNavigation(
  rowCount: number,
  columnCount: number,
  period: CellNavigationPeriodHandlers,
): CellNavigation {
  const [storedCell, setActiveCell] = useState(FIRST_CELL)
  const activeCell = clampCell(storedCell, rowCount, columnCount)
  const pendingFocus = useRef<PendingFocus | undefined>(undefined)

  // Invariante: o foco pendente é consumido na renderização que aplica a âncora nova (o `setState` do período roda no mesmo
  // evento da tecla). O efeito não tem deps de propósito: roda a cada render e só age quando há foco pendente.
  useEffect(() => {
    const pending = pendingFocus.current
    if (!pending) return
    pendingFocus.current = undefined
    const column = Math.min(pending.column, columnCount - 1)
    pending.container.querySelector<HTMLElement>(`[data-cell="${pending.row}:${column}"]`)?.focus()
  })

  function handleFocus(event: FocusEvent<HTMLDivElement>): void {
    const cell = (event.target as HTMLElement).dataset['cell']
    if (cell) setActiveCell(cell)
  }

  function handlePeriodKey(event: KeyboardEvent<HTMLDivElement>, row: number, column: number): void {
    event.preventDefault()
    const cell = `${row}:${column}`
    pendingFocus.current = { container: event.currentTarget, row, column }
    setActiveCell(cell)
    if (event.key === 'PageUp') period.onPreviousPeriod()
    else period.onNextPeriod()
  }

  function handleRowEdgeKey(event: KeyboardEvent<HTMLDivElement>, row: number): void {
    const column = event.key === 'Home' ? 0 : columnCount - 1
    const cell = `${row}:${column}`
    const target = event.currentTarget.querySelector<HTMLElement>(`[data-cell="${cell}"]`)
    if (!target) return
    event.preventDefault()
    setActiveCell(cell)
    target.focus()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const current = (event.target as HTMLElement).dataset['cell']
    if (!current) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const [row = 0, column = 0] = current.split(':').map(Number)
    if (event.key === 'PageUp' || event.key === 'PageDown') return handlePeriodKey(event, row, column)
    if (event.key === 'Home' || event.key === 'End') return handleRowEdgeKey(event, row)
    const step = ARROW_STEPS[event.key]
    if (!step) return
    const next = `${row + step[0]}:${column + step[1]}`
    const target = event.currentTarget.querySelector<HTMLElement>(`[data-cell="${next}"]`)
    if (!target) return
    event.preventDefault()
    setActiveCell(next)
    target.focus()
  }

  return { activeCell, handleFocus, handleKeyDown }
}

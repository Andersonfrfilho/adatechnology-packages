/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Search, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { usePaymentsText } from '../providers/PaymentsProvider'

export type ListToolbarProps = {
  readonly id: string
  readonly search: string
  readonly searchPlaceholder: string
  readonly onSearchChange: (search: string) => void
  readonly total: number | undefined
  /** Filtros estruturados, depois da busca. */
  readonly filters?: ReactNode
  readonly hasFilters: boolean
  readonly onClearFilters: () => void
  /** Ações da lista, à direita (exportar). */
  readonly actions?: ReactNode
}

/** Busca primeiro e mais larga, com rótulo em cima; filtros; total sempre visível; ações à direita. */
export function ListToolbar(props: ListToolbarProps) {
  const { messages, format } = usePaymentsText()
  const [draft, setDraft] = useState(props.search)
  const debounced = useDebouncedValue(draft)
  const { onSearchChange, search } = props

  useEffect(() => {
    if (debounced !== search) onSearchChange(debounced)
  }, [debounced, search, onSearchChange])

  // "Limpar filtros" de fora zera também o que está digitado.
  useEffect(() => setDraft(search), [search])

  return (
    <div className="apy-toolbar" role="search">
      <div className="apy-field apy-search">
        <label className="apy-label" htmlFor={`${props.id}-search`}>
          {messages.searchLabel}
        </label>
        <div className="apy-search-box">
          <Search aria-hidden="true" className="apy-icon" />
          <input
            id={`${props.id}-search`}
            className="apy-search-input"
            type="search"
            value={draft}
            placeholder={props.searchPlaceholder}
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
      </div>
      {props.filters}
      <div className="apy-toolbar-end">
        <span className="apy-total" aria-live="polite">
          {props.total === undefined
            ? ''
            : props.total === 1
              ? messages.resultCountOne
              : format('resultCount', { count: props.total })}
        </span>
        {props.hasFilters ? (
          <button type="button" className="apy-button apy-button--ghost" onClick={props.onClearFilters}>
            <X aria-hidden="true" className="apy-icon" />
            <span>{messages.clearFilters}</span>
          </button>
        ) : null}
        {props.actions}
      </div>
    </div>
  )
}

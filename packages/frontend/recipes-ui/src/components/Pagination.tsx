/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { ChevronLeft, ChevronRight } from 'lucide-react'

import { buildPageItems, PAGE_SIZE_OPTIONS } from '../lib/pagination'
import { useRecipesText } from '../providers/RecipesProvider'
import { SelectField } from './SelectField'

export type PaginationProps = {
  readonly id: string
  readonly page: number
  readonly totalPages: number
  readonly pageSize: number
  readonly onPageChange: (page: number) => void
  readonly onPageSizeChange: (pageSize: number) => void
  /** Total de resultados da lista. Mostra a contagem junto da paginação; com 0 a barra some. */
  readonly total?: number | undefined
}

/**
 * Componente único de paginação: total de resultados, itens por página e página atual.
 * Lista vazia (total 0) não mostra paginação: a mensagem de vazio já diz tudo.
 */
export function Pagination({ id, page, totalPages, pageSize, onPageChange, onPageSizeChange, total }: PaginationProps) {
  const { messages, format } = useRecipesText()
  if (total === 0) return null
  return (
    <div className="arc-pagination-bar">
      <div className="arc-pagination-summary">
        {total === undefined ? null : (
          <span className="arc-total" aria-live="polite">
            {total === 1 ? messages.resultCountOne : format('resultCount', { count: total })}
          </span>
        )}
        <SelectField
          id={`${id}-page-size`}
          label={messages.pageSize}
          value={String(pageSize)}
          options={PAGE_SIZE_OPTIONS.map((size) => ({ id: String(size), label: String(size) }))}
          onChange={(value) => onPageSizeChange(Number(value))}
        />
      </div>
      {totalPages > 1 ? (
        <nav className="arc-pagination" aria-label={messages.paginationLabel}>
          <button
            type="button"
            className="arc-page"
            aria-label={messages.paginationPrevious}
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            <ChevronLeft aria-hidden="true" className="arc-icon" />
          </button>
          {buildPageItems({ current: page, total: totalPages }).map((item) =>
            item.kind === 'gap' ? (
              <span key={item.key} className="arc-page-gap" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={item.page}
                type="button"
                className={`arc-page${item.page === page ? ' arc-page--current' : ''}`}
                aria-label={format('pageLabel', { page: item.page })}
                aria-current={item.page === page ? 'page' : undefined}
                disabled={item.page === page}
                onClick={() => onPageChange(item.page)}
              >
                {item.page}
              </button>
            ),
          )}
          <button
            type="button"
            className="arc-page"
            aria-label={messages.paginationNext}
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
          >
            <ChevronRight aria-hidden="true" className="arc-icon" />
          </button>
        </nav>
      ) : null}
    </div>
  )
}


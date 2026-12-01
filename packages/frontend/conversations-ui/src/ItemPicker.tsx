import { useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'

import { normalizeForSearch } from './quickReplies/quickReplySearch'

export type ItemPickerTone = 'positive' | 'neutral'

export type ItemPickerItem = {
  readonly id: string
  readonly label: string
  /** Segunda linha, curta: preço, situação. */
  readonly description?: string
  /** Etiqueta à direita ("Cabe nas datas"); a cor só reforça a palavra. */
  readonly badge?: { readonly label: string; readonly tone: ItemPickerTone }
}

export type ItemPickerLabels = {
  readonly search: string
  readonly searchPlaceholder: string
  readonly selectAll: string
  readonly selectMatches: string
  readonly clear: string
  readonly noMatch: string
  readonly selectedCount: (count: number) => string
  /** Botão que volta à sugestão do host (ex.: "Só os que cabem"); ausente, sem botão. */
  readonly selectSuggested?: string
}

export const DEFAULT_ITEM_PICKER_LABELS: ItemPickerLabels = {
  search: 'Buscar',
  searchPlaceholder: 'Digite para filtrar',
  selectAll: 'Marcar todos',
  selectMatches: 'Marcar os da busca',
  clear: 'Limpar',
  noMatch: 'Nada com esse nome.',
  selectedCount: (count) => (count === 1 ? '1 escolhido' : `${count} escolhidos`),
}

export type ItemPickerProps = {
  readonly items: readonly ItemPickerItem[]
  readonly selectedIds: readonly string[]
  readonly onChange: (ids: string[]) => void
  /** O que o host recomenda (os que servem ao caso); habilita `labels.selectSuggested`. */
  readonly suggestedIds?: readonly string[]
  readonly labels?: Partial<ItemPickerLabels>
}

/**
 * Escolher vários itens para mandar na conversa (pacotes, produtos, horários): busca sem acento, marcar e desmarcar com
 * clique ou teclado, marcar todos (ou só os da busca) e voltar à sugestão do host. Quem monta a mensagem é o host.
 */
export function ItemPicker({ items, selectedIds, onChange, suggestedIds, labels: labelsOverride }: ItemPickerProps): ReactNode {
  const labels = { ...DEFAULT_ITEM_PICKER_LABELS, ...labelsOverride }
  const [query, setQuery] = useState('')
  const term = normalizeForSearch(query.trim())
  const visible = items.filter((item) => normalizeForSearch(item.label).includes(term))

  function handleToggle(id: string): void {
    onChange(selectedIds.includes(id) ? selectedIds.filter((selected) => selected !== id) : [...selectedIds, id])
  }

  return (
    <div className="cv-item-picker">
      <label className="cv-item-picker__search">
        <span>{labels.search}</span>
        <input type="search" value={query} placeholder={labels.searchPlaceholder} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="cv-item-picker__actions">
        <span>{labels.selectedCount(selectedIds.length)}</span>
        <button type="button" onClick={() => onChange([...new Set([...selectedIds, ...visible.map((item) => item.id)])])}>
          {term ? labels.selectMatches : labels.selectAll}
        </button>
        {suggestedIds && labels.selectSuggested ? (
          <button type="button" onClick={() => onChange([...suggestedIds])}>{labels.selectSuggested}</button>
        ) : null}
        <button type="button" onClick={() => onChange([])}>{labels.clear}</button>
      </div>
      <div className="cv-item-picker__list" role="group" aria-label={labels.search}>
        {visible.length === 0 ? <p className="cv-item-picker__empty">{labels.noMatch}</p> : null}
        {visible.map((item) => (
          <label key={item.id} className="cv-item-picker__option">
            <input type="checkbox" checked={selectedIds.includes(item.id)} onChange={() => handleToggle(item.id)} />
            <span className="cv-item-picker__box" aria-hidden="true"><Check size={14} /></span>
            <span className="cv-item-picker__label">
              {item.label}
              {item.description ? <small>{item.description}</small> : null}
            </span>
            {item.badge ? <span className={`cv-item-picker__badge cv-item-picker__badge--${item.badge.tone}`}>{item.badge.label}</span> : null}
          </label>
        ))}
      </div>
    </div>
  )
}

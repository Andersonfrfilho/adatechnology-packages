import { useState } from 'react'

import { ResourceTimeline } from '../src'
import {
  buildStressData,
  PREVIEW_ITEMS,
  PREVIEW_MARKERS,
  PREVIEW_NOW,
  PREVIEW_RESOURCES,
  PREVIEW_STATUSES,
} from './previewData'

const STRESS = buildStressData()
const fixedNow = (): Date => PREVIEW_NOW

export function PreviewApp() {
  const [theme, setTheme] = useState<'claro' | 'verde'>('claro')
  const [locale, setLocale] = useState<'pt-BR' | 'en'>('pt-BR')
  const [isStress, setIsStress] = useState(false)
  const [lastEvent, setLastEvent] = useState('—')
  const data = isStress ? STRESS : { resources: PREVIEW_RESOURCES, items: PREVIEW_ITEMS }

  return (
    <main data-theme={theme} className="page">
      <header className="page-controls">
        <button type="button" onClick={() => setTheme(theme === 'claro' ? 'verde' : 'claro')}>
          Tema: {theme}
        </button>
        <button type="button" onClick={() => setLocale(locale === 'pt-BR' ? 'en' : 'pt-BR')}>
          Idioma: {locale}
        </button>
        <button type="button" onClick={() => setIsStress(!isStress)}>
          {isStress ? '50 recursos' : '4 recursos'}
        </button>
        <output aria-live="polite">Último evento: {lastEvent}</output>
      </header>
      <ResourceTimeline
        resources={data.resources}
        items={data.items}
        statuses={PREVIEW_STATUSES}
        dayMarkers={PREVIEW_MARKERS}
        defaultAnchor="2026-12-01"
        locale={locale}
        now={fixedNow}
        onItemClick={(item) => setLastEvent(`item ${item.label}`)}
        onCellClick={(resourceId, date) => setLastEvent(`criar ${resourceId} ${date}`)}
      />
    </main>
  )
}

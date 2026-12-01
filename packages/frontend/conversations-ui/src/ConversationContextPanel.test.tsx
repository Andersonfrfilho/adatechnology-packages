import { describe, expect, it } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { ConversationContextPanel } from './ConversationContextPanel'

const noop = () => {}

describe('ConversationContextPanel onSelect', () => {
  it('vira botão só no card preenchido que declara onSelect', () => {
    const markup = renderToStaticMarkup(
      <ConversationContextPanel
        defaultOpen
        entries={[
          { key: 'items', label: 'Itens', value: '2x Pudim, 1x Café', onSelect: noop },
          { key: 'code', label: 'Código', value: 'PED-1' },
          { key: 'time', label: 'Horário', onSelect: noop },
        ]}
      />,
    )

    expect(markup.match(/<button type="button" class="w-full/g)?.length).toBe(1)
    expect(markup).toContain('data-cv-tooltip="2x Pudim, 1x Café"')
  })
})

describe('ConversationContextPanel density', () => {
  const entries = [
    { key: 'kind', label: 'Tipo', value: 'Hospedagem', icon: '🏷️' },
    { key: 'name', label: 'Nome', value: 'Maria' },
  ]

  it('compacto: um item por linha, sem teto de altura e sem o ✓ de cada item', () => {
    const markup = renderToStaticMarkup(<ConversationContextPanel defaultOpen density="compact" entries={entries} />)
    expect(markup).toContain('cv-context-grid--compact')
    expect(markup.match(/cv-context-card--compact/g)?.length).toBe(2)
    expect(markup).not.toContain('max-h-64')
    expect(markup).not.toContain('lucide-check')
  })

  it('sem densidade: os cartões de sempre', () => {
    const markup = renderToStaticMarkup(<ConversationContextPanel defaultOpen entries={entries} />)
    expect(markup).toContain('max-h-64')
    expect(markup).not.toContain('cv-context-grid--compact')
  })

  it('tudo coletado: o "✓ N" do cabeçalho não repete o contador; com pendência, aparece', () => {
    const allCollected = renderToStaticMarkup(<ConversationContextPanel entries={entries} density="compact" defaultOpen={false} />)
    expect(allCollected).not.toContain('lucide-check')
    const withPending = renderToStaticMarkup(<ConversationContextPanel entries={[...entries, { key: 'mail', label: 'E-mail' }]} defaultOpen={false} />)
    expect(withPending).toContain('lucide-check')
  })
})

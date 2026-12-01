/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { act, useState } from 'react'

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'

import { setupDom, type DomHarness } from './domHarness.test-helper'
import { ItemPicker, type ItemPickerItem } from './ItemPicker'

let harness: DomHarness

beforeAll(async () => {
  harness = await setupDom()
})

afterAll(() => harness.teardown())

const ITEMS: readonly ItemPickerItem[] = [
  { id: 'casa', label: 'Casa grande', badge: { label: 'Cabe nas datas', tone: 'positive' } },
  { id: 'chale-a', label: 'Chalé Alvorada', description: 'A partir de R$ 2.100' },
  { id: 'chale-b', label: 'Chalé Céu Azul' },
]

let lastSelection: string[] = []

function Host() {
  const [selected, setSelected] = useState<string[]>(['casa'])
  lastSelection = selected
  return <ItemPicker items={ITEMS} selectedIds={selected} suggestedIds={['casa']} labels={{ selectSuggested: 'Só os que cabem' }} onChange={(ids) => setSelected(ids)} />
}

const buttonNamed = (container: HTMLElement, name: string): HTMLButtonElement | undefined =>
  Array.from(container.querySelectorAll('button')).find((button) => button.textContent === name)

async function search(container: HTMLElement, text: string): Promise<void> {
  const field = container.querySelector('.cv-item-picker__search input') as HTMLInputElement
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, text)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('ItemPicker', () => {
  it('busca sem acento, marca os da busca, marca todos, volta à sugestão e limpa', async () => {
    const { container, unmount } = harness.mount(<Host />)
    await search(container, 'chale')
    expect(container.querySelectorAll('.cv-item-picker__option').length).toBe(2)
    await act(async () => buttonNamed(container, 'Marcar os da busca')?.click())
    expect([...lastSelection].sort()).toEqual(['casa', 'chale-a', 'chale-b'])
    await act(async () => buttonNamed(container, 'Só os que cabem')?.click())
    expect(lastSelection).toEqual(['casa'])
    await search(container, '')
    await act(async () => buttonNamed(container, 'Marcar todos')?.click())
    expect(lastSelection.length).toBe(3)
    await act(async () => buttonNamed(container, 'Limpar')?.click())
    expect(lastSelection).toEqual([])
    expect(container.textContent).toContain('0 escolhidos')
    unmount()
  })

  it('a etiqueta e a descrição aparecem; sem resultado, avisa', async () => {
    const { container, unmount } = harness.mount(<Host />)
    expect(container.textContent).toContain('Cabe nas datas')
    expect(container.textContent).toContain('A partir de R$ 2.100')
    await search(container, 'zzz')
    expect(container.textContent).toContain('Nada com esse nome.')
    unmount()
  })
})

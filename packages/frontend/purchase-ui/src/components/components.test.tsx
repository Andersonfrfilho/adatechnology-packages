/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import type { PurchaseOrder } from '@adatechnology/purchase-contracts'
import { RecipesProvider, type RecipesApi } from '@adatechnology/recipes-ui'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { PurchaseProvider } from '../providers/PurchaseProvider'
import type { PurchaseApi } from '../providers/types'
import { OrderStatusChip } from './OrderStatusChip'
import { PurchaseOrdersWorkspace } from './PurchaseOrdersWorkspace'
import { ReceiveOrderForm } from './ReceiveOrderForm'
import { SendOrderDialog } from './SendOrderDialog'

const empty = { data: [], pagination: { total: 0, page: 1, pageSize: 20, totalPages: 1 } }
const recipesApi: RecipesApi = { listIngredients: async () => empty, getRecipe: async () => null }

const ORDER = {
  id: 'o1',
  number: 7,
  status: 'sent',
  isLate: true,
  lines: [{ id: 'l1', itemName: 'Tomate', purchaseUnit: 'cx', unitPrice: '80.0000', pendingQuantity: '2.0000' }],
} as unknown as PurchaseOrder

function render(api: PurchaseApi, node: ReactNode): string {
  return renderToStaticMarkup(
    <RecipesProvider api={recipesApi} locale="pt-BR">
      <PurchaseProvider api={api}>{node}</PurchaseProvider>
    </RecipesProvider>,
  )
}

const baseApi: PurchaseApi = {
  listOrders: async () => empty,
  getOrder: async () => ORDER,
  listSuppliers: async () => empty,
}

describe('purchase-ui', () => {
  it('situação do pedido com o selo de atrasado', () => {
    const html = render(baseApi, <OrderStatusChip status="sent" isLate />)
    expect(html).toContain('Enviado')
    expect(html).toContain('Atrasado')
  })

  it('lista de pedidos sem createOrder não mostra "Novo pedido"', () => {
    expect(render(baseApi, <PurchaseOrdersWorkspace />)).not.toContain('Novo pedido')
    expect(render({ ...baseApi, createOrder: async () => ORDER }, <PurchaseOrdersWorkspace />)).toContain('Novo pedido')
  })

  it('conferência já vem com o que falta e só oferece o XML quando o host liga previewNfe', () => {
    const noop = () => undefined
    const without = render({ ...baseApi, receiveOrder: async () => ({}) as never }, <ReceiveOrderForm order={ORDER} onReceived={noop} onCancel={noop} />)
    expect(without).toContain('Chegada do pedido 7')
    expect(without).toContain('value="2"')
    expect(without).not.toContain('Importar XML da nota')
    const withNfe = render(
      { ...baseApi, receiveOrder: async () => ({}) as never, previewNfe: async () => ({}) as never },
      <ReceiveOrderForm order={ORDER} onReceived={noop} onCancel={noop} />,
    )
    expect(withNfe).toContain('Importar XML da nota')
  })

  it('envio mostra só os canais ligados, mais copiar e marcar como enviado', () => {
    const noop = () => undefined
    const api = { ...baseApi, sendOrder: async () => ORDER, getOrderMessage: async () => ({ text: 'Pedido 7' }) }
    const html = render(api, <SendOrderDialog order={ORDER} channels={['whatsapp']} onSent={noop} onCancel={noop} />)
    expect(html).toContain('WhatsApp')
    expect(html).not.toContain('E-mail')
    expect(html).toContain('Marcar como enviado')
    expect(html).toContain('Copiar texto')
  })
})

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Vai dentro do `RecipesProvider` do `recipes-ui`: as telas de compras usam as mesmas peças (campo, seleção,
 * paginação, confirmação), o mesmo idioma, a mesma moeda e os mesmos tokens `--arc-*`.
 */

import { useRecipesText } from '@adatechnology/recipes-ui'
import { createContext, useContext, useMemo, type ReactNode } from 'react'

import { interpolate, resolvePurchaseMessages, type PurchaseMessages } from '../locales'
import type { PurchaseApi } from './types'

type PurchaseContextValue = { readonly api: PurchaseApi; readonly messages: PurchaseMessages }

const PurchaseContext = createContext<PurchaseContextValue | null>(null)

export type PurchaseProviderProps = {
  readonly api: PurchaseApi
  readonly messages?: Partial<PurchaseMessages>
  readonly children: ReactNode
}

export function PurchaseProvider({ api, messages, children }: PurchaseProviderProps) {
  const { locale } = useRecipesText()
  const value = useMemo(
    () => ({ api, messages: { ...resolvePurchaseMessages(locale), ...messages } }),
    [api, locale, messages],
  )
  return <PurchaseContext.Provider value={value}>{children}</PurchaseContext.Provider>
}

function usePurchaseContext(): PurchaseContextValue {
  const value = useContext(PurchaseContext)
  if (!value) throw new Error('purchase-ui: componente usado fora de <PurchaseProvider>')
  return value
}

export function usePurchaseApi(): PurchaseApi {
  return usePurchaseContext().api
}

export type PurchaseText = {
  readonly messages: PurchaseMessages
  readonly locale: string
  readonly currency: string
  readonly format: (key: keyof PurchaseMessages, values: Readonly<Record<string, string | number>>) => string
}

export function usePurchaseText(): PurchaseText {
  const { messages } = usePurchaseContext()
  const { locale, currency } = useRecipesText()
  return useMemo(
    () => ({ messages, locale, currency, format: (key, values) => interpolate(messages[key], values) }),
    [messages, locale, currency],
  )
}

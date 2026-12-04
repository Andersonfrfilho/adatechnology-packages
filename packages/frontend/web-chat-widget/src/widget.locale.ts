/**
 * Copyright (c) 2026 Ada Technology. All rights reserved.
 *
 * This source code is proprietary and confidential. Unauthorized copying,
 * modification, distribution, or use of this file, via any medium, is
 * strictly prohibited without prior written permission from Ada Technology.
 */

import english from './widget.locale.en.json'
import spanish from './widget.locale.es.json'
import portuguese from './widget.locale.json'
import chinese from './widget.locale.zh-CN.json'

export type WidgetLocale = typeof portuguese

export const DEFAULT_LOCALE_CODE = 'pt-BR'

const LOCALES: Readonly<Record<string, WidgetLocale>> = {
  'pt-BR': portuguese,
  en: english,
  es: spanish,
  'zh-CN': chinese,
}

export type ResolvedLocale = {
  readonly code: string
  readonly texts: WidgetLocale
}

/** Codigo desconhecido ou ausente cai no portugues: o site que nao declara nada continua como era. */
export function resolveLocale(code: string | null | undefined): ResolvedLocale {
  const normalized = code?.trim() ?? ''
  const texts = Object.hasOwn(LOCALES, normalized) ? LOCALES[normalized] : undefined

  return texts ? { code: normalized, texts } : { code: DEFAULT_LOCALE_CODE, texts: portuguese }
}

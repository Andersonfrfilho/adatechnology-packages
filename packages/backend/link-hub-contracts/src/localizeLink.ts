/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { HubLink, LinkTranslation, LinkTranslations, PublicHubLink } from './linkHub.types'

function findTranslation(params: {
  readonly translations: LinkTranslations
  readonly locale?: string
}): LinkTranslation | undefined {
  const { translations, locale } = params
  if (!locale) return undefined
  const exact = translations[locale]
  if (exact) return exact
  const lowered = locale.toLowerCase()
  const sameCase = Object.keys(translations).find((key) => key.toLowerCase() === lowered)
  if (sameCase) return translations[sameCase]
  const language = lowered.split('-')[0] ?? ''
  const sameLanguage = Object.keys(translations).find((key) => key.toLowerCase().split('-')[0] === language)
  return sameLanguage ? translations[sameLanguage] : undefined
}

/** Exact locale, then same language (`en-US` → `en`), then the base text. Empty translated text falls back too. */
export function localizeLink(params: { readonly link: HubLink; readonly locale?: string }): PublicHubLink {
  const { link } = params
  const translation = findTranslation({ translations: link.translations, locale: params.locale })
  const title = translation?.title?.trim() || link.title
  const subtitle = translation?.subtitle?.trim() || link.subtitle
  return {
    id: link.id,
    title,
    ...(subtitle ? { subtitle } : {}),
    url: link.url,
    icon: link.icon,
    isHighlighted: link.isHighlighted,
  }
}

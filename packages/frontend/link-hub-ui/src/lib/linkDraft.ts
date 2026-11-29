/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  isSafeLinkUrl,
  LINK_LIMITS,
  type CreateLinkInput,
  type HubLink,
  type LinkIcon,
  type LinkTranslations,
} from '@adatechnology/link-hub-contracts'

export type LinkDraft = {
  readonly title: string
  readonly subtitle: string
  readonly url: string
  readonly icon: LinkIcon
  readonly isEnabled: boolean
  readonly isHighlighted: boolean
  readonly translations: LinkTranslations
}

export type LinkDraftErrors = { readonly title?: 'required'; readonly url?: 'required' | 'invalid' }

export const EMPTY_LINK_DRAFT: LinkDraft = {
  title: '',
  subtitle: '',
  url: '',
  icon: 'link',
  isEnabled: true,
  isHighlighted: false,
  translations: {},
}

export function draftFromLink(link: HubLink): LinkDraft {
  return {
    title: link.title,
    subtitle: link.subtitle ?? '',
    url: link.url,
    icon: link.icon,
    isEnabled: link.isEnabled,
    isHighlighted: link.isHighlighted,
    translations: link.translations,
  }
}

export function validateLinkDraft(draft: LinkDraft): LinkDraftErrors {
  const url = draft.url.trim()
  return {
    ...(draft.title.trim() === '' ? { title: 'required' as const } : {}),
    ...(url === '' ? { url: 'required' as const } : isSafeLinkUrl(url) ? {} : { url: 'invalid' as const }),
  }
}

export function hasDraftErrors(errors: LinkDraftErrors): boolean {
  return errors.title !== undefined || errors.url !== undefined
}

function cleanTranslations(translations: LinkTranslations): LinkTranslations {
  const entries = Object.entries(translations)
    .map(([locale, value]) => {
      const title = value.title?.trim().slice(0, LINK_LIMITS.TITLE) ?? ''
      const subtitle = value.subtitle?.trim().slice(0, LINK_LIMITS.SUBTITLE) ?? ''
      return [locale, { ...(title ? { title } : {}), ...(subtitle ? { subtitle } : {}) }] as const
    })
    .filter(([, value]) => Object.keys(value).length > 0)
  return Object.fromEntries(entries)
}

/** Same shape for create and update: an empty subtitle clears it. */
export function draftToInput(draft: LinkDraft): CreateLinkInput & { subtitle: string } {
  return {
    title: draft.title.trim(),
    subtitle: draft.subtitle.trim(),
    url: draft.url.trim(),
    icon: draft.icon,
    isEnabled: draft.isEnabled,
    isHighlighted: draft.isHighlighted,
    translations: cleanTranslations(draft.translations),
  }
}

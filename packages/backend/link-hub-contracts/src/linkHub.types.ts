/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

// Brand marks render the official logo; the rest are generic pictograms.
export const LINK_ICON = {
  WHATSAPP: 'whatsapp',
  INSTAGRAM: 'instagram',
  FACEBOOK: 'facebook',
  TIKTOK: 'tiktok',
  YOUTUBE: 'youtube',
  X: 'x',
  AIRBNB: 'airbnb',
  BOOKING: 'booking',
  GOOGLE_MAPS: 'google-maps',
  TRIPADVISOR: 'tripadvisor',
  WEBSITE: 'website',
  CALENDAR: 'calendar',
  LODGING: 'lodging',
  RESTAURANT: 'restaurant',
  MENU: 'menu',
  EVENT: 'event',
  MAP: 'map',
  PHONE: 'phone',
  EMAIL: 'email',
  MESSAGE: 'message',
  STAR: 'star',
  GIFT: 'gift',
  TICKET: 'ticket',
  CAMERA: 'camera',
  NEWS: 'news',
  LINK: 'link',
} as const
export type LinkIcon = (typeof LINK_ICON)[keyof typeof LINK_ICON]
export const LINK_ICONS: readonly LinkIcon[] = Object.values(LINK_ICON)

export function isLinkIcon(value: unknown): value is LinkIcon {
  return typeof value === 'string' && (LINK_ICONS as readonly string[]).includes(value)
}

export type LinkTranslation = {
  readonly title?: string
  readonly subtitle?: string
}

/** Keyed by locale (`en`, `es`, `zh-CN`…). The base `title`/`subtitle` are the fallback for any missing text. */
export type LinkTranslations = Readonly<Record<string, LinkTranslation>>

export type LinkClickStats = {
  readonly total: number
  readonly last30Days: number
  readonly lastClickedAt?: string
}

export type HubLink = {
  readonly id: string
  readonly title: string
  readonly subtitle?: string
  readonly url: string
  readonly icon: LinkIcon
  readonly isEnabled: boolean
  /** Drawn as a filled button above the others (e.g. "Reservar"). */
  readonly isHighlighted: boolean
  readonly sortOrder: number
  readonly translations: LinkTranslations
  readonly clicks: LinkClickStats
  readonly createdAt: string
  readonly updatedAt: string
}

/** What the public page receives: enabled links only, already in the visitor's language. */
export type PublicHubLink = {
  readonly id: string
  readonly title: string
  readonly subtitle?: string
  readonly url: string
  readonly icon: LinkIcon
  readonly isHighlighted: boolean
}

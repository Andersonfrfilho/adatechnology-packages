/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { LinkIcon } from '@adatechnology/link-hub-contracts'
import {
  BedDouble,
  BookOpen,
  CalendarDays,
  Camera,
  Gift,
  Globe,
  Link,
  Mail,
  MapPin,
  MessageCircle,
  Newspaper,
  PartyPopper,
  Phone,
  Star,
  Ticket,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react'

import { BRAND_ICON_COLORS, BRAND_ICON_INK, BRAND_ICON_PATHS, type BrandIconName } from './brandIconPaths'

const BRAND_BY_ICON: Partial<Record<LinkIcon, BrandIconName>> = {
  whatsapp: 'whatsapp',
  instagram: 'instagram',
  facebook: 'facebook',
  tiktok: 'tiktok',
  youtube: 'youtube',
  x: 'x',
  airbnb: 'airbnb',
  booking: 'booking',
  'google-maps': 'googleMaps',
  tripadvisor: 'tripadvisor',
}

const GENERIC_BY_ICON: Partial<Record<LinkIcon, LucideIcon>> = {
  website: Globe,
  calendar: CalendarDays,
  lodging: BedDouble,
  restaurant: UtensilsCrossed,
  menu: BookOpen,
  event: PartyPopper,
  map: MapPin,
  phone: Phone,
  email: Mail,
  message: MessageCircle,
  star: Star,
  gift: Gift,
  ticket: Ticket,
  camera: Camera,
  news: Newspaper,
  link: Link,
}

export type LinkIconGlyphProps = {
  readonly icon: LinkIcon
  readonly size?: number
  readonly className?: string
}

export function isBrandIcon(icon: LinkIcon): boolean {
  return BRAND_BY_ICON[icon] !== undefined
}

/** Background and glyph colors of a brand chip; `undefined` for generic icons (they follow the theme). */
export function brandIconColors(icon: LinkIcon): { readonly background: string; readonly ink: string } | undefined {
  const brand = BRAND_BY_ICON[icon]
  return brand ? { background: BRAND_ICON_COLORS[brand], ink: BRAND_ICON_INK[brand] } : undefined
}

/** Official logo for brands (one color, follows `currentColor`), Lucide pictogram for the rest. */
export function LinkIconGlyph({ icon, size = 22, className }: LinkIconGlyphProps) {
  const brand = BRAND_BY_ICON[icon]
  if (brand) {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="currentColor"
        aria-hidden="true"
        focusable="false"
        className={className}
      >
        <path d={BRAND_ICON_PATHS[brand]} />
      </svg>
    )
  }
  const Glyph = GENERIC_BY_ICON[icon] ?? Link
  return <Glyph size={size} aria-hidden="true" focusable={false} className={className} strokeWidth={1.9} />
}

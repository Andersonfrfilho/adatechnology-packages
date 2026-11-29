/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { z } from 'zod'

import { LINK_ICONS, type LinkIcon } from './linkHub.types'
import { isSafeLinkUrl } from './linkUrl'

export const LINK_LIMITS = {
  TITLE: 80,
  SUBTITLE: 120,
  URL: 2048,
  LOCALES: 12,
  DEFAULT_MAX_LINKS: 50,
} as const

const LOCALE_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/

const titleSchema = z.string().trim().min(1).max(LINK_LIMITS.TITLE)
const subtitleSchema = z.string().trim().max(LINK_LIMITS.SUBTITLE)

export const linkUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(LINK_LIMITS.URL)
  .refine(isSafeLinkUrl, { message: 'Use um endereço http(s), mailto:, tel: ou um caminho do site (/…).' })

export const linkIconSchema = z.enum(LINK_ICONS as [LinkIcon, ...LinkIcon[]])

export const linkTranslationsSchema = z
  .record(
    z.string().regex(LOCALE_PATTERN),
    z.object({ title: z.string().trim().max(LINK_LIMITS.TITLE).optional(), subtitle: subtitleSchema.optional() }),
  )
  .refine((value) => Object.keys(value).length <= LINK_LIMITS.LOCALES, { message: 'Idiomas demais.' })

export const createLinkSchema = z.object({
  title: titleSchema,
  subtitle: subtitleSchema.optional(),
  url: linkUrlSchema,
  icon: linkIconSchema.default('link'),
  isEnabled: z.boolean().default(true),
  isHighlighted: z.boolean().default(false),
  translations: linkTranslationsSchema.default({}),
})
export type CreateLinkInput = z.input<typeof createLinkSchema>
export type CreateLinkData = z.output<typeof createLinkSchema>

export const updateLinkSchema = z
  .object({
    title: titleSchema,
    subtitle: subtitleSchema,
    url: linkUrlSchema,
    icon: linkIconSchema,
    isEnabled: z.boolean(),
    isHighlighted: z.boolean(),
    translations: linkTranslationsSchema,
  })
  .partial()
export type UpdateLinkInput = z.input<typeof updateLinkSchema>
export type UpdateLinkData = z.output<typeof updateLinkSchema>

export const reorderLinksSchema = z.object({ ids: z.array(z.string().uuid()).max(500) })
export type ReorderLinksInput = z.input<typeof reorderLinksSchema>

export const publicLinksQuerySchema = z.object({ lang: z.string().trim().max(35).optional() })
export type PublicLinksQuery = z.output<typeof publicLinksQuerySchema>

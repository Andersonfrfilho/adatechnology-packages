/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export { LINK_ICON, LINK_ICONS, isLinkIcon } from './linkHub.types'
export type {
  LinkIcon,
  LinkTranslation,
  LinkTranslations,
  LinkClickStats,
  HubLink,
  PublicHubLink,
} from './linkHub.types'

export { isSafeLinkUrl, isExternalLinkUrl } from './linkUrl'
export { localizeLink } from './localizeLink'

export {
  LinkHubError,
  LINK_HUB_ERROR_CODES,
  LinkNotFoundError,
  LinkLimitReachedError,
  InvalidLinkOrderError,
  LinkHubConfigMissingError,
} from './errors'
export type { LinkHubErrorCode } from './errors'

export {
  LINK_LIMITS,
  linkUrlSchema,
  linkIconSchema,
  linkTranslationsSchema,
  createLinkSchema,
  updateLinkSchema,
  reorderLinksSchema,
  publicLinksQuerySchema,
} from './schemas'
export type {
  CreateLinkInput,
  CreateLinkData,
  UpdateLinkInput,
  UpdateLinkData,
  ReorderLinksInput,
  PublicLinksQuery,
} from './schemas'

export { DEFAULT_ADMIN_SCOPES, DEFAULT_PUBLIC_CACHE_CONTROL, CLICK_STATS_WINDOW_DAYS } from './defaults'

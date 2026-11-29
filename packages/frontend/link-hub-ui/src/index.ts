/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export type { LinkHubAdminApi, LinkHubPublicApi } from './api/linkHubApi.types'
export { createLinkHubFetchApi, LinkHubApiError } from './api/createLinkHubFetchApi'
export type { CreateLinkHubFetchApiParams } from './api/createLinkHubFetchApi'

export { LinkIconGlyph, isBrandIcon, brandIconColors } from './icons/LinkIconGlyph'
export type { LinkIconGlyphProps } from './icons/LinkIconGlyph'
export { BRAND_ICON_PATHS, BRAND_ICON_COLORS } from './icons/brandIconPaths'
export type { BrandIconName } from './icons/brandIconPaths'

export { LinkHubPage, LinkHubHeader } from './public/LinkHubPage'
export type { LinkHubPageProps, LinkHubHeaderProps } from './public/LinkHubPage'
export { LinkHubButton } from './public/LinkHubButton'
export type { LinkHubButtonProps, RenderLinkParams } from './public/LinkHubButton'

export { LinkHubWorkspace } from './panel/LinkHubWorkspace'
export type { LinkHubWorkspaceProps } from './panel/LinkHubWorkspace'
export { LinkEditorDialog } from './panel/LinkEditorDialog'
export type { LinkEditorDialogProps, LinkHubLocaleOption } from './panel/LinkEditorDialog'
export { useLinkHubAdmin } from './panel/useLinkHubAdmin'
export type { LinkHubNotice, LinkHubLoadState } from './panel/useLinkHubAdmin'
export { IconPicker } from './panel/IconPicker'
export { Switch } from './panel/Switch'

export { moveItem } from './lib/moveItem'
export { EMPTY_LINK_DRAFT, draftFromLink, draftToInput, validateLinkDraft } from './lib/linkDraft'
export type { LinkDraft, LinkDraftErrors } from './lib/linkDraft'

export {
  linkHubPublicLabelsFor,
  linkHubPublicLabelsPtBr,
  linkHubPublicLabelsEn,
  linkHubPublicLabelsEs,
  linkHubPublicLabelsZhCn,
} from './locales/publicLabels'
export type { LinkHubPublicLabels } from './locales/publicLabels'
export { linkHubPanelLabelsPtBr, linkHubPanelLabelsEn } from './locales/panelLabels'
export type { LinkHubPanelLabels } from './locales/panelLabels'

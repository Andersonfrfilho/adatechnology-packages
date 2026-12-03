/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export {
  ContentProvider,
  useContentAdminApi,
  useCommunityApi,
  useContentPublicApi,
  useContentText,
  useRenderLink,
} from './providers/ContentProvider'
export type { ContentProviderProps, ContentText } from './providers/ContentProvider'
export type {
  CommunityContentProvider,
  CommunityLimits,
  ContentAdminApi,
  CountPostsParams,
  ContentPublicApi,
  DateTimeInputProps,
  ListPostsParams,
  ListPublishedPostsParams,
  ListReportsParams,
  ModeratePostsParams,
  RenderDateTimeInput,
  RenderLink,
  RenderLinkProps,
  RejectPostParams,
  RenderSelect,
  ReportPostParams,
  SelectInputProps,
  UnpublishCommunityPostParams,
} from './providers/types'

export { ContentWorkspace } from './components/ContentWorkspace'
export type { ContentWorkspaceProps } from './components/ContentWorkspace'
export { PostList } from './components/PostList'
export type { PostListProps, ListExportContext } from './components/PostList'
export { PostEditor } from './components/PostEditor'
export type { PostEditorProps } from './components/PostEditor'
export { Tooltip } from './components/Tooltip'
export type { TooltipProps } from './components/Tooltip'
export { MarkdownEditor } from './components/MarkdownEditor'
export type { MarkdownEditorProps } from './components/MarkdownEditor'
export { EmojiPicker } from './components/EmojiPicker'
export type { EmojiPickerProps } from './components/EmojiPicker'
export { FilePicker } from './components/FilePicker'
export type { FilePickerProps } from './components/FilePicker'
export { StatusChip } from './components/StatusChip'
export type { StatusChipProps } from './components/StatusChip'
export { TagsInput } from './components/TagsInput'
export type { TagsInputProps } from './components/TagsInput'

export { CommunityStoriesPage } from './components/CommunityStoriesPage'
export type { CommunityStoriesPageProps } from './components/CommunityStoriesPage'
export { CommunityStoryEditor } from './components/CommunityStoryEditor'
export type { CommunityStoryEditorProps } from './components/CommunityStoryEditor'
export { CommunityStatusPill } from './components/CommunityStatusPill'
export type { CommunityStatusPillProps } from './components/CommunityStatusPill'
export { CommunityPostReview } from './components/CommunityPostReview'
export type { CommunityPostReviewProps } from './components/CommunityPostReview'
export { CommunitySettingsPanel } from './components/CommunitySettingsPanel'
export type { CommunitySettingsPanelProps } from './components/CommunitySettingsPanel'
export { CommunityReportsPage } from './components/CommunityReportsPage'
export type { CommunityReportsPageProps } from './components/CommunityReportsPage'

export { PostCard } from './components/PostCard'
export type { PostCardProps } from './components/PostCard'
export { PostListPage } from './components/PostListPage'
export type { PostListPageProps } from './components/PostListPage'
export { PublicOriginTabs } from './components/PublicOriginTabs'
export type { PublicOriginTabsProps } from './components/PublicOriginTabs'
export { ReportPostDialog } from './components/ReportPostDialog'
export type { ReportPostDialogProps } from './components/ReportPostDialog'
export { PostPage } from './components/PostPage'
export type { PostPageProps } from './components/PostPage'
export { PostShareBar } from './components/PostShareBar'
export type { PostShareBarProps } from './components/PostShareBar'
export { ShareButtons } from './components/ShareButtons'
export type { ShareButtonsProps } from './components/ShareButtons'
export { COMMUNITY_MARKDOWN_PROPS, MarkdownContent } from './components/MarkdownContent'
export type { MarkdownContentProps } from './components/MarkdownContent'
export { Pagination } from './components/Pagination'
export type { PaginationProps } from './components/Pagination'

// Camada headless: monte a própria tela sobre a mesma lógica.
export { usePostEditor, COVER_MAX_BYTES, COVER_MIME_TYPES } from './hooks/usePostEditor'
export type { PostEditorState, EditorFeedback, UploadImageResult } from './hooks/usePostEditor'
export { usePostList } from './hooks/usePostList'
export type { PostListFilters, PostListTab } from './hooks/usePostList'
export {
  parseListUrlState,
  serializeListUrlState,
  parsePublicOriginTab,
  serializePublicListState,
  PAGE_SIZE_OPTIONS,
} from './lib/listUrlState'
export type { ListUrlState, PublicOriginTab } from './lib/listUrlState'
export { POST_LIST_TAB } from './hooks/usePostList'
export { usePendingReviewCount } from './hooks/usePendingReviewCount'
export { useCommunityStoryEditor } from './hooks/useCommunityStoryEditor'
export type { StoryDraft, StoryFeedback } from './hooks/useCommunityStoryEditor'
export { useUnsavedChangesGuard } from './hooks/useUnsavedChangesGuard'
export { useAsyncResource } from './hooks/useAsyncResource'
export type { AsyncResource } from './hooks/useAsyncResource'

export { communityErrorMessage, retryAfterHours } from './lib/communityAuthor'
export type { CommunityErrorMessage } from './lib/communityAuthor'
export { getCommunityPostView, canSubmitCommunityPost } from './lib/communityStatus'
export type { CommunityPostView } from './lib/communityStatus'
export { summarizeBulkResult, pluralMessage } from './lib/bulkSummary'
export { getModerationActions, hasCommunityModeration, isNoteValid, NOTE_MAX_LENGTH } from './lib/moderation'
export type { ModerationActions } from './lib/moderation'
export { appendShareUtm, buildShareLinks, SHARE_ACTION, SHARE_NETWORK, SHARE_NETWORKS } from './lib/share'
export type { BuildShareLinksParams, ShareAction, ShareNetwork, ShareLink } from './lib/share'
export { resolveListOrigins } from './lib/listOrigin'
export type { ListOriginParams, ListOrigins } from './lib/listOrigin'
export { buildPostMeta } from './lib/seo'
export type { PostMeta } from './lib/seo'
export { formatPostDate, toDateTimeLocalValue, fromDateTimeLocalValue } from './lib/format'
export { insertImage, insertLink, insertText, toggleLinePrefix, toggleWrap } from './lib/markdownFormat'
export type { LinePrefixKind, TextSelection } from './lib/markdownFormat'
export { searchEmoji, EMOJI_BY_CATEGORY, EMOJI_CATEGORIES } from './lib/emoji'
export { buildPageItems } from './lib/pagination'
export type { PageItem } from './lib/pagination'
export {
  draftFromPost,
  draftToInput,
  isDraftDirty,
  deriveSlug,
  validateDraft,
  splitTagInput,
  EMPTY_POST_DRAFT,
  DRAFT_ERROR,
} from './lib/postDraft'
export type { PostDraft, DraftErrorField } from './lib/postDraft'

export { resolveContentMessages, interpolate, DEFAULT_CONTENT_LOCALE } from './locales'
export type { ContentMessages, ContentLocale } from './locales'

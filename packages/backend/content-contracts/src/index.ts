/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export {
  POST_STATUS,
  POST_STATUSES,
  isPostStatus,
  POST_ORIGIN,
  POST_ORIGINS,
  COMMUNITY_MODERATION,
  COMMUNITY_MODERATIONS,
  COMMUNITY_REVISION_STATE,
  DEFAULT_CONTENT_SETTINGS,
  RECURRENCE_FREQUENCY,
  RECURRENCE_FREQUENCIES,
} from './content.types'
export type {
  PostStatus,
  PostOrigin,
  CommunityModeration,
  CommunityRevision,
  CommunityRevisionState,
  CommunityPost,
  CommunityPostStatus,
  ContentSettings,
  BulkModerationResult,
  PostReport,
  Post,
  PostSummary,
  PublicPost,
  PublicPostSummary,
  TagCount,
  Pagination,
  Paginated,
  PostCounts,
  PostReportWithPost,
  ReportedPostRef,
  RecurrenceFrequency,
  RecurrenceRule,
} from './content.types'

export {
  ContentError,
  CONTENT_ERROR_CODES,
  PostNotFoundError,
  DuplicateSlugError,
  InvalidSlugError,
  ConfigMissingError,
  InvalidCoverImageError,
  ImageStorageDisabledError,
  NotATemplateError,
  TemplateNotPublishableError,
  PostNotPublishedError,
  RepublishDateInFutureError,
  RecurrenceNotFoundError,
  CommunityUnauthenticatedError,
  CommunityAuthorNotEligibleError,
  CommunityDailyLimitError,
  CommunityTermsRequiredError,
  CommunityTooManyImagesError,
  CommunityImageNotAllowedError,
  InvalidPostTransitionError,
  PostStateChangedError,
  ActorRequiredError,
  CommunityPostReadOnlyError,
  ReportNotFoundError,
} from './errors'
export type { ContentErrorCode, InvalidImageReason } from './errors'

export {
  POST_LIMITS,
  POST_SORT_FIELDS,
  slugSchema,
  httpUrlSchema,
  postFieldsSchema,
  createPostSchema,
  updatePostSchema,
  publishPostSchema,
  countPostsQuerySchema,
  listPostsQuerySchema,
  listPublishedPostsQuerySchema,
  saveAsTemplateSchema,
  createFromTemplateSchema,
  republishPostSchema,
  createRecurrenceSchema,
  updateRecurrenceSchema,
  POST_ORIGIN_FILTERS,
  BULK_MODERATION_ACTIONS,
  communityDisplayNameSchema,
  createCommunityPostSchema,
  updateCommunityPostSchema,
  submitCommunityPostSchema,
  approvePostSchema,
  rejectPostSchema,
  unpublishCommunityPostSchema,
  bulkModerationSchema,
  contentSettingsSchema,
  createPostReportSchema,
  REPORT_STATUSES,
  listPostReportsQuerySchema,
  communityRevisionSchema,
} from './schemas'
export type {
  ApprovePostInput,
  PostSortField,
  CreatePostInput,
  UpdatePostInput,
  PublishPostInput,
  CountPostsQuery,
  ListPostsQuery,
  ListPublishedPostsQuery,
  SaveAsTemplateInput,
  CreateFromTemplateInput,
  RepublishPostInput,
  CreateRecurrenceInput,
  UpdateRecurrenceInput,
  PostOriginFilter,
  BulkModerationAction,
  CreateCommunityPostInput,
  UpdateCommunityPostInput,
  SubmitCommunityPostInput,
  RejectPostInput,
  UnpublishCommunityPostInput,
  BulkModerationInput,
  ContentSettingsInput,
  CreatePostReportInput,
  ReportStatus,
  ListPostReportsQuery,
} from './schemas'

export { POST_EVENT, DEFAULT_ADMIN_SCOPES, DEFAULT_PUBLIC_CACHE_CONTROL } from './providers'
export type {
  ContentImageStoragePort,
  ClockPort,
  LoggerPort,
  LogMeta,
  PostEventType,
  PostChangedEvent,
  ContentHooks,
  CommunityAuthorPort,
  CommunityAuthorIdentity,
  CommunityEligibility,
  CommunitySubmissionKind,
  CommunityPostSubmittedEvent,
  CommunityReviewDecision,
  CommunityReviewTarget,
  CommunityPostReviewedEvent,
  PostReportedEvent,
  ContentFeedConfig,
  ContentModuleConfig,
} from './providers'

export {
  slugify,
  isValidSlug,
  withSlugSuffix,
  buildShortSlug,
  SLUG_MAX_LENGTH,
  DEFAULT_SHORT_SLUG_LENGTH,
  PT_BR_STOP_WORDS,
} from './slugify'
export type { ShortSlugOptions } from './slugify'
export {
  buildPostRef,
  buildPostPath,
  parsePostRef,
  parsePostPath,
  isCanonicalPostRef,
  isShortId,
  SHORT_ID_LENGTH,
} from './postPath'
export type { ParsedPostRef } from './postPath'
export { normalizeTag, normalizeTags, buildTagLabels, formatTagLabel, TAG_MAX_LENGTH, TAGS_MAX_COUNT } from './tags'
export type { TagLabels } from './tags'
export { estimateReadingTimeMinutes, countWords, buildExcerpt, DEFAULT_WORDS_PER_MINUTE } from './readingTime'

export { parseMarkdown } from './markdown/parseMarkdown'
export { parseInline } from './markdown/parseInline'
export {
  renderMarkdownToHtml,
  renderMarkdownDocument,
  escapeHtml,
  resolveHeadingLevel,
  DEFAULT_LINK_REL,
  COMMUNITY_LINK_REL,
} from './markdown/renderHtml'
export type { MarkdownRenderOptions } from './markdown/renderHtml'
export { markdownToPlainText, documentToPlainText, inlineToPlainText } from './markdown/plainText'
export { sanitizeLinkUrl, sanitizeImageUrl, isAbsoluteHttpUrl, isProtocolRelativeUrl } from './markdown/sanitizeUrl'
export { collectImageSources } from './markdown/collectImageSources'
export { createHeadingIdGenerator } from './markdown/headingIds'
export type {
  MarkdownBlock,
  MarkdownInline,
  MarkdownDocument,
  MarkdownFigureImage,
  MarkdownGalleryImage,
} from './markdown/markdown.types'

export {
  buildRssFeed,
  buildAtomFeed,
  buildSitemapXml,
  buildPostUrl,
  escapeXml,
  DEFAULT_POST_PATH_TEMPLATE,
} from './feed'
export type { FeedChannel, FeedItem, SitemapEntry } from './feed'

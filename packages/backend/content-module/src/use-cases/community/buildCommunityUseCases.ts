/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ContentDependencies } from '../contentModule.types'
import type { CommunityDependencies } from '../types/community.types'
import { GetContentSettingsUseCase, UpdateContentSettingsUseCase } from './ContentSettings.use-cases'
import { CreateCommunityPostUseCase } from './CreateCommunityPost.use-case'
import { DeleteOwnCommunityPostUseCase } from './DeleteOwnCommunityPost.use-case'
import { GetOwnCommunityPostUseCase, ListOwnCommunityPostsUseCase } from './ReadOwnCommunityPosts.use-cases'
import {
  ApproveCommunityPostUseCase,
  ArchiveCommunityPostUseCase,
  RejectCommunityPostUseCase,
  UnpublishCommunityPostUseCase,
} from './ModerateCommunityPost.use-cases'
import { ModerateCommunityPostsInBulkUseCase } from './ModerateCommunityPostsInBulk.use-case'
import { CreatePostReportUseCase, ListPostReportsUseCase, ResolvePostReportUseCase } from './PostReport.use-cases'
import { ResolveCommunityAuthorUseCase } from './ResolveCommunityAuthor.use-case'
import { SubmitCommunityPostUseCase } from './SubmitCommunityPost.use-case'
import { UpdateOwnCommunityPostUseCase } from './UpdateOwnCommunityPost.use-case'
import { UploadCommunityImageUseCase } from './UploadCommunityImage.use-case'

export type CommunityUseCases = {
  readonly resolveCommunityAuthor: ResolveCommunityAuthorUseCase
  readonly listOwnCommunityPosts: ListOwnCommunityPostsUseCase
  readonly getOwnCommunityPost: GetOwnCommunityPostUseCase
  readonly createCommunityPost: CreateCommunityPostUseCase
  readonly updateOwnCommunityPost: UpdateOwnCommunityPostUseCase
  readonly submitCommunityPost: SubmitCommunityPostUseCase
  readonly deleteOwnCommunityPost: DeleteOwnCommunityPostUseCase
  readonly approveCommunityPost: ApproveCommunityPostUseCase
  readonly rejectCommunityPost: RejectCommunityPostUseCase
  readonly unpublishCommunityPost: UnpublishCommunityPostUseCase
  readonly archiveCommunityPost: ArchiveCommunityPostUseCase
  readonly moderateCommunityPostsInBulk: ModerateCommunityPostsInBulkUseCase
  readonly getContentSettings: GetContentSettingsUseCase
  readonly updateContentSettings: UpdateContentSettingsUseCase
  readonly createPostReport: CreatePostReportUseCase
  readonly listPostReports: ListPostReportsUseCase
  readonly resolvePostReport: ResolvePostReportUseCase
  /** Também exige `providers.imageStorage`. */
  readonly uploadCommunityImage?: UploadCommunityImageUseCase
}

export function isCommunityEnabled(dependencies: ContentDependencies): dependencies is CommunityDependencies {
  return dependencies.communityAuthor !== undefined && dependencies.community !== undefined
}

/** Capacidade por ausência: sem a porta do autor, nenhum use case de comunidade existe. */
export function buildCommunityUseCases(dependencies: ContentDependencies): Partial<CommunityUseCases> {
  if (!isCommunityEnabled(dependencies)) return {}
  return {
    resolveCommunityAuthor: new ResolveCommunityAuthorUseCase(dependencies),
    listOwnCommunityPosts: new ListOwnCommunityPostsUseCase(dependencies),
    getOwnCommunityPost: new GetOwnCommunityPostUseCase(dependencies),
    createCommunityPost: new CreateCommunityPostUseCase(dependencies),
    updateOwnCommunityPost: new UpdateOwnCommunityPostUseCase(dependencies),
    submitCommunityPost: new SubmitCommunityPostUseCase(dependencies),
    deleteOwnCommunityPost: new DeleteOwnCommunityPostUseCase(dependencies),
    approveCommunityPost: new ApproveCommunityPostUseCase(dependencies),
    rejectCommunityPost: new RejectCommunityPostUseCase(dependencies),
    unpublishCommunityPost: new UnpublishCommunityPostUseCase(dependencies),
    archiveCommunityPost: new ArchiveCommunityPostUseCase(dependencies),
    moderateCommunityPostsInBulk: new ModerateCommunityPostsInBulkUseCase(dependencies),
    getContentSettings: new GetContentSettingsUseCase(dependencies),
    updateContentSettings: new UpdateContentSettingsUseCase(dependencies),
    createPostReport: new CreatePostReportUseCase(dependencies),
    listPostReports: new ListPostReportsUseCase(dependencies),
    resolvePostReport: new ResolvePostReportUseCase(dependencies),
    ...(dependencies.imageStorage ? { uploadCommunityImage: new UploadCommunityImageUseCase(dependencies) } : {}),
  }
}

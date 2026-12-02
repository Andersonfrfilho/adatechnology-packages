/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ContentDependencies } from '../contentModule.types'
import type { CommunityDependencies } from '../types/community.types'
import { CreateCommunityPostUseCase } from './CreateCommunityPost.use-case'
import { DeleteOwnCommunityPostUseCase } from './DeleteOwnCommunityPost.use-case'
import { GetOwnCommunityPostUseCase, ListOwnCommunityPostsUseCase } from './ReadOwnCommunityPosts.use-cases'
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
    ...(dependencies.imageStorage ? { uploadCommunityImage: new UploadCommunityImageUseCase(dependencies) } : {}),
  }
}

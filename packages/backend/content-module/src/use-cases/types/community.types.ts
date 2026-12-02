/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type {
  BulkModerationInput,
  CommunityAuthorPort,
  ContentSettingsInput,
  CreateCommunityPostInput,
  CreatePostReportInput,
  ListPostReportsQuery,
  RejectPostInput,
  UnpublishCommunityPostInput,
  UpdateCommunityPostInput,
} from '@adatechnology/content-contracts'

import type { CommunityStorePort, ContentDependencies } from '../contentModule.types'

/** Resultado de `ResolveCommunityAuthor`: quem escreve, já autenticado e elegível nesta requisição. */
export type CommunityAuthorContext = {
  readonly companyId: string
  readonly accountId: string
  readonly defaultDisplayName: string
  readonly referenceMonth?: string
}

export type CommunityDependencies = ContentDependencies & {
  readonly community: CommunityStorePort
  readonly communityAuthor: CommunityAuthorPort
}

export type ResolveCommunityAuthorParams = { readonly headers: Readonly<Record<string, string>> }

export type ListOwnCommunityPostsParams = {
  readonly author: CommunityAuthorContext
  readonly page?: number
  readonly pageSize?: number
}

export type GetOwnCommunityPostParams = { readonly author: CommunityAuthorContext; readonly id: string }

export type CreateCommunityPostParams = {
  readonly author: CommunityAuthorContext
  readonly input: CreateCommunityPostInput
}

export type UpdateOwnCommunityPostParams = {
  readonly author: CommunityAuthorContext
  readonly id: string
  readonly input: UpdateCommunityPostInput
}

export type SubmitCommunityPostParams = {
  readonly author: CommunityAuthorContext
  readonly id: string
  readonly termsAccepted: boolean | undefined
}

export type DeleteOwnCommunityPostParams = { readonly author: CommunityAuthorContext; readonly id: string }

export type UploadCommunityImageParams = {
  readonly author: CommunityAuthorContext
  readonly bytes: Uint8Array
  readonly mimeType: string
}

export type UploadCommunityImageResult = { readonly url: string; readonly key: string }

/** Ações da equipe: `companyId` e `actorUserId` vêm do `auth` da rota, nunca do corpo. */
export type ModerateCommunityPostParams = {
  readonly companyId: string
  readonly id: string
  readonly actorUserId: string
  /** `updatedAt` (ISO) que a tela da equipe leu; mudou desde então = 409 em vez de decidir sobre texto não visto. */
  readonly expectedUpdatedAt?: string | undefined
}

export type RejectCommunityPostParams = ModerateCommunityPostParams & { readonly input: RejectPostInput }

export type UnpublishCommunityPostParams = ModerateCommunityPostParams & {
  readonly input?: UnpublishCommunityPostInput
}

export type ModerateCommunityPostsInBulkParams = {
  readonly companyId: string
  readonly actorUserId: string
  readonly input: BulkModerationInput
}

export type UpdateContentSettingsParams = { readonly companyId: string; readonly input: ContentSettingsInput }

export type CreatePostReportParams = {
  readonly companyId: string
  readonly postId: string
  readonly input: CreatePostReportInput
}

export type ListPostReportsParams = { readonly companyId: string } & Partial<ListPostReportsQuery>

export type ResolvePostReportParams = {
  readonly companyId: string
  readonly id: string
  readonly actorUserId: string
}

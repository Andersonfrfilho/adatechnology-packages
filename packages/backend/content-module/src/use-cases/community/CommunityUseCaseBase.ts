/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Base dos casos de uso do hóspede: busca por dono (post alheio é 404, não revela existência),
 * validação das fotos do corpo e gravação com o aviso `onPostChanged`.
 */

import {
  collectImageSources,
  CommunityImageNotAllowedError,
  CommunityTooManyImagesError,
  parseMarkdown,
  POST_ORIGIN,
  POST_STATUS,
  PostNotFoundError,
  PostStateChangedError,
  type ContentSettings,
  type PostEventType,
} from '@adatechnology/content-contracts'

import type { NewPostRow, PostRow } from '../../schema/schema'
import { notifyPostChanged } from '../../shared/notifyPostChanged'
import { toPost } from '../../shared/toContract'
import { PostUseCaseBase } from '../Post.use-cases'
import type { CommunityAuthorContext, CommunityDependencies } from '../types/community.types'

export abstract class CommunityUseCaseBase extends PostUseCaseBase {
  constructor(protected override readonly dependencies: CommunityDependencies) {
    super(dependencies)
  }

  protected getSettings(companyId: string): Promise<ContentSettings> {
    return this.dependencies.community.getSettings({ companyId })
  }

  protected async findOwned(author: CommunityAuthorContext, id: string): Promise<PostRow> {
    const row = await this.dependencies.posts.findById({ companyId: author.companyId, id })
    const isOwned =
      row?.origin === POST_ORIGIN.COMMUNITY &&
      row.authorAccountId === author.accountId &&
      row.status !== POST_STATUS.ARCHIVED
    if (!row || !isOwned) throw new PostNotFoundError(id)
    return row
  }

  /** Grava só se o post ainda é o `row` que foi lido: outra requisição no meio (equipe decidindo, segunda aba) é 409. */
  protected async persist(params: {
    readonly author: CommunityAuthorContext
    readonly row: PostRow
    readonly values: Partial<NewPostRow>
    readonly event: PostEventType
  }): Promise<PostRow> {
    const { author, row: current, values, event } = params
    const row = await this.dependencies.posts.update({
      companyId: author.companyId,
      id: current.id,
      values,
      expected: { status: current.status, updatedAt: current.updatedAt },
    })
    if (!row) throw new PostStateChangedError(current.id)
    await notifyPostChanged(this.dependencies, event, toPost(row, this.now()))
    return row
  }

  /** Só foto enviada por esta conta, nesta empresa, entra no corpo: URL externa seria rastreio sem moderação. */
  protected async assertBodyImages(params: {
    readonly author: CommunityAuthorContext
    readonly body: string
    readonly settings: ContentSettings
  }): Promise<readonly string[]> {
    const sources = collectImageSources(parseMarkdown(params.body))
    if (sources.length > params.settings.maxImagesPerPost) {
      throw new CommunityTooManyImagesError(params.settings.maxImagesPerPost)
    }
    const unique = [...new Set(sources)]
    const owned = await this.dependencies.community.findOwnedImageUrls({
      companyId: params.author.companyId,
      accountId: params.author.accountId,
      urls: unique,
    })
    if (owned.length !== unique.length) throw new CommunityImageNotAllowedError()
    return sources
  }
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  COMMUNITY_MODERATION,
  CommunityTermsRequiredError,
  InvalidPostTransitionError,
  POST_EVENT,
  POST_STATUS,
  type CommunityPost,
} from '@adatechnology/content-contracts'

import type { NewPostRow, PostRow } from '../../schema/schema'
import { COMMUNITY_ACTION, DEFAULT_TERMS_VERSION } from '../../shared/community.constant'
import { notifyCommunityPostSubmitted } from '../../shared/notifyCommunityPostSubmitted'
import { toCommunityPost } from '../../shared/toContract'
import type { SubmitCommunityPostParams } from '../types/community.types'
import { CommunityUseCaseBase } from './CommunityUseCaseBase'

const SUBMITTABLE_STATUSES: readonly string[] = [POST_STATUS.DRAFT, POST_STATUS.REJECTED]

export class SubmitCommunityPostUseCase extends CommunityUseCaseBase {
  async execute(params: SubmitCommunityPostParams): Promise<CommunityPost> {
    const { author, id } = params
    const row = await this.findOwned(author, id)
    if (params.termsAccepted !== true) throw new CommunityTermsRequiredError()
    if (!SUBMITTABLE_STATUSES.includes(row.status))
      throw new InvalidPostTransitionError(row.status, COMMUNITY_ACTION.SUBMIT)

    const settings = await this.getSettings(author.companyId)
    // `after` publica só o primeiro envio: um post recusado já foi visto pela equipe e volta para a fila.
    const isPublishedNow =
      settings.communityModeration === COMMUNITY_MODERATION.AFTER && row.status === POST_STATUS.DRAFT
    const now = this.now()
    const termsVersion = this.dependencies.config.termsVersion ?? DEFAULT_TERMS_VERSION
    const values: Partial<NewPostRow> = {
      status: isPublishedNow ? POST_STATUS.PUBLISHED : POST_STATUS.PENDING_REVIEW,
      termsAcceptedAt: now,
      termsVersion,
      submittedAt: now,
      reviewNote: null,
      ...(isPublishedNow ? { publishedAt: now } : {}),
      ...(row.authorReferenceMonth === null && author.referenceMonth
        ? { authorReferenceMonth: author.referenceMonth }
        : {}),
    }
    const updated = await this.persist({
      author,
      row,
      values,
      event: isPublishedNow ? POST_EVENT.PUBLISHED : POST_EVENT.UPDATED,
    })
    await this.notifySubmitted({ row: updated, moderation: settings.communityModeration, termsVersion })
    return toCommunityPost(updated)
  }

  private notifySubmitted(params: {
    readonly row: PostRow
    readonly moderation: (typeof COMMUNITY_MODERATION)[keyof typeof COMMUNITY_MODERATION]
    readonly termsVersion: string
  }): Promise<void> {
    const { row } = params
    return notifyCommunityPostSubmitted(this.dependencies, {
      companyId: row.companyId,
      postId: row.id,
      authorAccountId: row.authorAccountId ?? '',
      kind: 'new',
      moderation: params.moderation,
      termsVersion: params.termsVersion,
    })
  }
}

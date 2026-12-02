/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Decisões da equipe (máquina de estados do design, coluna "equipe"). Célula sem ação é
 * `InvalidPostTransitionError` (409). Aprovar uma revisão copia o texto novo para as colunas vivas
 * e só então o público passa a ler a versão nova; recusar uma revisão deixa o post no ar como está.
 */

import {
  collectImageSources,
  COMMUNITY_REVISION_STATE,
  InvalidPostTransitionError,
  parseMarkdown,
  POST_EVENT,
  POST_STATUS,
  rejectPostSchema,
  unpublishCommunityPostSchema,
  type CommunityRevision,
  type Post,
} from '@adatechnology/content-contracts'

import type { NewPostRow } from '../../schema/schema'
import { COMMUNITY_ACTION, REVIEW_DECISION, REVIEW_TARGET } from '../../shared/community.constant'
import { toPost } from '../../shared/toContract'
import type {
  ModerateCommunityPostParams,
  RejectCommunityPostParams,
  UnpublishCommunityPostParams,
} from '../types/community.types'
import { CommunityModerationUseCaseBase } from './CommunityModerationUseCaseBase'

export class ApproveCommunityPostUseCase extends CommunityModerationUseCaseBase {
  async execute(params: ModerateCommunityPostParams): Promise<Post> {
    const row = await this.findCommunityPost(params)
    const { actorUserId, expectedUpdatedAt } = params
    if (row.status === POST_STATUS.PENDING_REVIEW) {
      const values = { status: POST_STATUS.PUBLISHED, publishedAt: this.now(), reviewNote: null, pendingRevision: null }
      return this.decide({
        row,
        values,
        event: POST_EVENT.PUBLISHED,
        decision: REVIEW_DECISION.APPROVED,
        target: REVIEW_TARGET.POST,
        actorUserId,
        expectedUpdatedAt,
      })
    }
    const revision = this.openRevision(row)
    if (row.status === POST_STATUS.PUBLISHED && revision) {
      const values = this.revisionValues(revision)
      return this.decide({
        row,
        values,
        event: POST_EVENT.UPDATED,
        decision: REVIEW_DECISION.APPROVED,
        target: REVIEW_TARGET.REVISION,
        actorUserId,
        expectedUpdatedAt,
      })
    }
    throw new InvalidPostTransitionError(row.status, COMMUNITY_ACTION.APPROVE)
  }

  private revisionValues(revision: CommunityRevision): Partial<NewPostRow> {
    return {
      title: revision.title,
      excerpt: revision.excerpt,
      body: revision.body,
      readingTimeMinutes: this.readingTime(revision.body),
      coverImageUrl: collectImageSources(parseMarkdown(revision.body))[0] ?? null,
      pendingRevision: null,
      reviewNote: null,
    }
  }
}

export class RejectCommunityPostUseCase extends CommunityModerationUseCaseBase {
  async execute(params: RejectCommunityPostParams): Promise<Post> {
    const { note, expectedUpdatedAt: expectedFromBody } = rejectPostSchema.parse(params.input)
    const expectedUpdatedAt = expectedFromBody ?? params.expectedUpdatedAt
    const row = await this.findCommunityPost(params)
    const { actorUserId } = params
    if (row.status === POST_STATUS.PENDING_REVIEW) {
      const values = { status: POST_STATUS.REJECTED, reviewNote: note }
      return this.decide({
        row,
        values,
        event: POST_EVENT.UPDATED,
        decision: REVIEW_DECISION.REJECTED,
        target: REVIEW_TARGET.POST,
        actorUserId,
        expectedUpdatedAt,
      })
    }
    const revision = this.openRevision(row)
    if (row.status === POST_STATUS.PUBLISHED && revision) {
      const values = { pendingRevision: { ...revision, state: COMMUNITY_REVISION_STATE.REJECTED }, reviewNote: note }
      return this.decide({
        row,
        values,
        event: POST_EVENT.UPDATED,
        decision: REVIEW_DECISION.REJECTED,
        target: REVIEW_TARGET.REVISION,
        actorUserId,
        expectedUpdatedAt,
      })
    }
    throw new InvalidPostTransitionError(row.status, COMMUNITY_ACTION.REJECT)
  }
}

export class UnpublishCommunityPostUseCase extends CommunityModerationUseCaseBase {
  /** Tira do ar sem apagar: o autor vê a nota e pode editar e reenviar. A revisão aberta some junto. */
  async execute(params: UnpublishCommunityPostParams): Promise<Post> {
    const { note } = unpublishCommunityPostSchema.parse(params.input ?? {})
    const row = await this.findCommunityPost(params)
    if (row.status !== POST_STATUS.PUBLISHED) {
      throw new InvalidPostTransitionError(row.status, COMMUNITY_ACTION.UNPUBLISH)
    }
    const values = { status: POST_STATUS.REJECTED, reviewNote: note ?? null, pendingRevision: null }
    return this.decide({
      row,
      values,
      event: POST_EVENT.UNPUBLISHED,
      decision: REVIEW_DECISION.UNPUBLISHED,
      target: REVIEW_TARGET.POST,
      actorUserId: params.actorUserId,
      expectedUpdatedAt: params.expectedUpdatedAt,
    })
  }
}

export class ArchiveCommunityPostUseCase extends CommunityModerationUseCaseBase {
  /** Idempotente: já arquivado devolve o post sem gravar nem avisar de novo. */
  async execute(params: ModerateCommunityPostParams): Promise<Post> {
    const row = await this.findCommunityPost(params)
    if (row.status === POST_STATUS.ARCHIVED) return toPost(row, this.now())
    return this.decide({
      row,
      values: { status: POST_STATUS.ARCHIVED, pendingRevision: null },
      event: POST_EVENT.ARCHIVED,
      decision: REVIEW_DECISION.ARCHIVED,
      target: REVIEW_TARGET.POST,
      actorUserId: params.actorUserId,
      expectedUpdatedAt: params.expectedUpdatedAt,
    })
  }
}

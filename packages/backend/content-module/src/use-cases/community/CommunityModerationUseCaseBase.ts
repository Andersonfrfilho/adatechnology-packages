/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Base das ações da equipe sobre post da comunidade: só enxerga origem `community` (um post da equipe
 * responde 404 aqui) e toda decisão gravada avisa `onPostChanged` e `onCommunityPostReviewed`.
 */

import {
  COMMUNITY_REVISION_STATE,
  POST_ORIGIN,
  PostNotFoundError,
  PostStateChangedError,
  type CommunityReviewDecision,
  type CommunityReviewTarget,
  type Post,
  type PostEventType,
  type PostStatus,
} from '@adatechnology/content-contracts'

import type { NewPostRow, PostRow } from '../../schema/schema'
import { notifyCommunityPostReviewed } from '../../shared/notifyCommunityPostReviewed'
import { notifyPostChanged } from '../../shared/notifyPostChanged'
import { readPendingRevision, toPost } from '../../shared/toContract'
import { PostUseCaseBase, type PostReference } from '../Post.use-cases'
import type { CommunityDependencies } from '../types/community.types'

export type ReviewDecisionParams = {
  readonly row: PostRow
  readonly values: Partial<NewPostRow>
  readonly event: PostEventType
  readonly decision: CommunityReviewDecision
  readonly target: CommunityReviewTarget
  readonly actorUserId: string
  readonly expectedUpdatedAt?: string | undefined
}

export abstract class CommunityModerationUseCaseBase extends PostUseCaseBase {
  constructor(protected override readonly dependencies: CommunityDependencies) {
    super(dependencies)
  }

  protected async findCommunityPost(reference: PostReference): Promise<PostRow> {
    const row = await this.dependencies.posts.findById(reference)
    if (!row || row.origin !== POST_ORIGIN.COMMUNITY) throw new PostNotFoundError(reference.id)
    return row
  }

  /** Revisão que ainda espera decisão; uma já recusada não volta para a fila. */
  protected openRevision(row: PostRow): ReturnType<typeof readPendingRevision> {
    const revision = readPendingRevision(row)
    return revision?.state === COMMUNITY_REVISION_STATE.PENDING ? revision : null
  }

  protected async decide(params: ReviewDecisionParams): Promise<Post> {
    const { row, values, event, decision, target, actorUserId, expectedUpdatedAt } = params
    const updated = await this.dependencies.posts.update({
      companyId: row.companyId,
      id: row.id,
      values,
      expected: { status: row.status, updatedAt: expectedUpdatedAt ? new Date(expectedUpdatedAt) : row.updatedAt },
    })
    if (!updated) throw new PostStateChangedError(row.id)
    const post = toPost(updated, this.now())
    await notifyPostChanged(this.dependencies, event, post)
    await notifyCommunityPostReviewed(this.dependencies, {
      companyId: row.companyId,
      postId: row.id,
      authorAccountId: row.authorAccountId ?? '',
      decision,
      target,
      actorUserId,
      statusBefore: row.status as PostStatus,
      statusAfter: updated.status as PostStatus,
    })
    return post
  }
}

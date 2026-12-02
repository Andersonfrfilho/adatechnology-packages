/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Lote de moderação: cada id segue sozinho (`Promise.allSettled`), então um id inválido não derruba
 * os outros e o resultado diz, por id, o que falhou e por quê.
 */

import {
  bulkModerationSchema,
  ContentError,
  rejectPostSchema,
  type BulkModerationAction,
  type BulkModerationResult,
} from '@adatechnology/content-contracts'

import { BULK_UNEXPECTED_FAILURE } from '../../shared/community.constant'
import type {
  CommunityDependencies,
  ModerateCommunityPostParams,
  ModerateCommunityPostsInBulkParams,
} from '../types/community.types'
import { CommunityModerationUseCaseBase } from './CommunityModerationUseCaseBase'
import {
  ApproveCommunityPostUseCase,
  ArchiveCommunityPostUseCase,
  RejectCommunityPostUseCase,
  UnpublishCommunityPostUseCase,
} from './ModerateCommunityPost.use-cases'

type ItemAction = (params: ModerateCommunityPostParams, note: string | undefined) => Promise<unknown>

export class ModerateCommunityPostsInBulkUseCase extends CommunityModerationUseCaseBase {
  private readonly actions: Record<BulkModerationAction, ItemAction>

  constructor(dependencies: CommunityDependencies) {
    super(dependencies)
    const approve = new ApproveCommunityPostUseCase(dependencies)
    const reject = new RejectCommunityPostUseCase(dependencies)
    const unpublish = new UnpublishCommunityPostUseCase(dependencies)
    const archive = new ArchiveCommunityPostUseCase(dependencies)
    this.actions = {
      approve: (item) => approve.execute(item),
      reject: (item, note) => reject.execute({ ...item, input: { note: note ?? '' } }),
      unpublish: (item, note) => unpublish.execute({ ...item, ...(note ? { input: { note } } : {}) }),
      archive: (item) => archive.execute(item),
    }
  }

  async execute(params: ModerateCommunityPostsInBulkParams): Promise<BulkModerationResult> {
    const { action, ids, note, expectedUpdatedAt } = bulkModerationSchema.parse(params.input)
    // Sem nota todos os ids falhariam igual: é erro do pedido, não de cada item.
    if (action === 'reject') rejectPostSchema.parse({ note })
    const uniqueIds = [...new Set(ids)]
    const settled = await Promise.allSettled(
      uniqueIds.map((id) =>
        this.actions[action](
          {
            companyId: params.companyId,
            id,
            actorUserId: params.actorUserId,
            expectedUpdatedAt: expectedUpdatedAt?.[id],
          },
          note,
        ),
      ),
    )
    const succeeded: string[] = []
    const failed: { id: string; code: string; message: string }[] = []
    settled.forEach((result, index) => {
      const id = uniqueIds[index] ?? ''
      if (result.status === 'fulfilled') succeeded.push(id)
      else failed.push({ id, ...describeFailure(result.reason) })
    })
    return { succeeded, failed }
  }
}

function describeFailure(reason: unknown): { code: string; message: string } {
  if (reason instanceof ContentError) return { code: reason.code, message: reason.message }
  return BULK_UNEXPECTED_FAILURE
}

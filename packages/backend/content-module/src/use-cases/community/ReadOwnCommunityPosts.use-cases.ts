/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { POST_LIMITS, type CommunityPost, type Paginated } from '@adatechnology/content-contracts'

import { toCommunityPost, toPagination } from '../../shared/toContract'
import type { GetOwnCommunityPostParams, ListOwnCommunityPostsParams } from '../types/community.types'
import { CommunityUseCaseBase } from './CommunityUseCaseBase'

const DEFAULT_PAGE_SIZE = 20

export class ListOwnCommunityPostsUseCase extends CommunityUseCaseBase {
  async execute(params: ListOwnCommunityPostsParams): Promise<Paginated<CommunityPost>> {
    const page = Math.max(1, Math.trunc(params.page ?? 1))
    const pageSize = Math.min(
      POST_LIMITS.PUBLIC_PAGE_SIZE,
      Math.max(1, Math.trunc(params.pageSize ?? DEFAULT_PAGE_SIZE)),
    )
    const result = await this.dependencies.community.listByAuthor({
      companyId: params.author.companyId,
      accountId: params.author.accountId,
      page,
      pageSize,
    })
    return {
      data: result.rows.map(toCommunityPost),
      pagination: toPagination({ total: result.total, page, pageSize }),
    }
  }
}

export class GetOwnCommunityPostUseCase extends CommunityUseCaseBase {
  async execute(params: GetOwnCommunityPostParams): Promise<CommunityPost> {
    return toCommunityPost(await this.findOwned(params.author, params.id))
  }
}

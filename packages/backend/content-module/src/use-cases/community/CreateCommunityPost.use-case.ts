/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  CommunityDailyLimitError,
  createCommunityPostSchema,
  DuplicateSlugError,
  POST_EVENT,
  POST_ORIGIN,
  POST_STATUS,
  type CommunityPost,
} from '@adatechnology/content-contracts'

import { isUniqueViolation } from '../../shared/isUniqueViolation'
import { notifyPostChanged } from '../../shared/notifyPostChanged'
import { toCommunityPost, toPost } from '../../shared/toContract'
import type { CreateCommunityPostParams } from '../types/community.types'
import { CommunityUseCaseBase } from './CommunityUseCaseBase'

const MIN_RETRY_SECONDS = 1

export class CreateCommunityPostUseCase extends CommunityUseCaseBase {
  async execute(params: CreateCommunityPostParams): Promise<CommunityPost> {
    const { author } = params
    const input = createCommunityPostSchema.parse(params.input)
    const settings = await this.getSettings(author.companyId)
    const sources = await this.assertBodyImages({ author, body: input.body, settings })
    const slug = await this.generateSlug(author.companyId, input.title)
    const now = this.now()

    const outcome = await this.dependencies.community
      .createWithDailyLimit({
        accountId: author.accountId,
        limit: settings.communityDailyLimit,
        now,
        values: {
          companyId: author.companyId,
          slug,
          shortId: await this.generateShortId(author.companyId),
          title: input.title,
          body: input.body,
          excerpt: input.excerpt || null,
          coverImageUrl: sources[0] ?? null,
          status: POST_STATUS.DRAFT,
          origin: POST_ORIGIN.COMMUNITY,
          authorAccountId: author.accountId,
          authorDisplayName: input.displayName ?? author.defaultDisplayName,
          readingTimeMinutes: this.readingTime(input.body),
          createdAt: now,
          updatedAt: now,
        },
      })
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) throw new DuplicateSlugError(slug)
        throw error
      })

    if (outcome.isLimited) {
      const seconds = Math.ceil((outcome.freesUpAt.getTime() - now.getTime()) / 1000)
      throw new CommunityDailyLimitError(settings.communityDailyLimit, Math.max(MIN_RETRY_SECONDS, seconds))
    }
    await notifyPostChanged(this.dependencies, POST_EVENT.CREATED, toPost(outcome.row, now))
    return toCommunityPost(outcome.row)
  }
}

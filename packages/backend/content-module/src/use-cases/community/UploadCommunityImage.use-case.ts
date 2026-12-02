/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Foto do hóspede: mesmas regras de formato e tamanho do upload da equipe, chave própria e registro em
 * `community_images` (só URL registrada pode entrar no corpo). O teto em 24 h acompanha o que o limite
 * diário de posts permite escrever: posts por dia × fotos por post.
 */

import { CommunityDailyLimitError } from '@adatechnology/content-contracts'

import { COMMUNITY_IMAGE_KEY_PREFIX, COMMUNITY_WINDOW_MS } from '../../shared/community.constant'
import type { UploadCommunityImageParams, UploadCommunityImageResult } from '../types/community.types'
import { UploadImageUseCase } from '../UploadImage.use-case'
import { CommunityUseCaseBase } from './CommunityUseCaseBase'

export class UploadCommunityImageUseCase extends CommunityUseCaseBase {
  private readonly uploadImage = new UploadImageUseCase(this.dependencies)

  async execute(params: UploadCommunityImageParams): Promise<UploadCommunityImageResult> {
    const { author } = params
    const now = this.now()
    await this.assertUnderDailyCap({ author, now })

    const uploaded = await this.uploadImage.execute({
      companyId: author.companyId,
      bytes: params.bytes,
      mimeType: params.mimeType,
      keyPrefix: COMMUNITY_IMAGE_KEY_PREFIX,
    })
    await this.dependencies.community.recordImage({
      companyId: author.companyId,
      accountId: author.accountId,
      storageKey: uploaded.key,
      url: uploaded.url,
      createdAt: now,
    })
    return uploaded
  }

  private async assertUnderDailyCap(params: {
    readonly author: UploadCommunityImageParams['author']
    readonly now: Date
  }): Promise<void> {
    const { author, now } = params
    const settings = await this.getSettings(author.companyId)
    const cap = settings.communityDailyLimit * settings.maxImagesPerPost
    const recent = await this.dependencies.community.listRecentImageDates({
      companyId: author.companyId,
      accountId: author.accountId,
      since: new Date(now.getTime() - COMMUNITY_WINDOW_MS),
    })
    const blocking = recent[recent.length - cap]
    if (recent.length < cap || !blocking) return
    const seconds = Math.ceil((blocking.getTime() + COMMUNITY_WINDOW_MS - now.getTime()) / 1000)
    throw new CommunityDailyLimitError(cap, Math.max(1, seconds))
  }
}

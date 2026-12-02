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
    const cap = await this.dailyCap(author.companyId)
    // Recusa barata antes de gravar o arquivo; a checagem que vale sob concorrência é a do registro, abaixo.
    await this.assertUnderDailyCap({ author, now, cap })

    const uploaded = await this.uploadImage.execute({
      companyId: author.companyId,
      bytes: params.bytes,
      mimeType: params.mimeType,
      keyPrefix: COMMUNITY_IMAGE_KEY_PREFIX,
    })
    const outcome = await this.dependencies.community.recordImageWithDailyCap({
      companyId: author.companyId,
      accountId: author.accountId,
      storageKey: uploaded.key,
      url: uploaded.url,
      createdAt: now,
      cap,
    })
    if (outcome.isLimited) throw this.limitError(cap, outcome.freesUpAt, now)
    return uploaded
  }

  private async dailyCap(companyId: string): Promise<number> {
    const settings = await this.getSettings(companyId)
    return settings.communityDailyLimit * settings.maxImagesPerPost
  }

  private async assertUnderDailyCap(params: {
    readonly author: UploadCommunityImageParams['author']
    readonly now: Date
    readonly cap: number
  }): Promise<void> {
    const { author, now, cap } = params
    const recent = await this.dependencies.community.listRecentImageDates({
      companyId: author.companyId,
      accountId: author.accountId,
      since: new Date(now.getTime() - COMMUNITY_WINDOW_MS),
    })
    const blocking = recent[recent.length - cap]
    if (recent.length < cap || !blocking) return
    throw this.limitError(cap, new Date(blocking.getTime() + COMMUNITY_WINDOW_MS), now)
  }

  private limitError(cap: number, freesUpAt: Date, now: Date): CommunityDailyLimitError {
    const seconds = Math.ceil((freesUpAt.getTime() - now.getTime()) / 1000)
    return new CommunityDailyLimitError(cap, Math.max(1, seconds))
  }
}

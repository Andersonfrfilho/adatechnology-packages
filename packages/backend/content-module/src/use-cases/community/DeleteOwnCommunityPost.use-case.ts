/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Excluir é arquivar anonimizado: o texto, o nome e a capa somem, mas a linha fica para reservar o
 * slug (link já compartilhado) e para continuar contando no limite diário (apagar e recriar não o burla).
 */

import { POST_EVENT, POST_STATUS } from '@adatechnology/content-contracts'

import type { NewPostRow } from '../../schema/schema'
import { ANONYMIZED_TITLE } from '../../shared/community.constant'
import type { DeleteOwnCommunityPostParams } from '../types/community.types'
import { CommunityUseCaseBase } from './CommunityUseCaseBase'

const ANONYMIZED_VALUES: Partial<NewPostRow> = {
  status: POST_STATUS.ARCHIVED,
  title: ANONYMIZED_TITLE,
  body: '',
  excerpt: null,
  coverImageUrl: null,
  coverImageAlt: null,
  authorDisplayName: null,
  pendingRevision: null,
  reviewNote: null,
  readingTimeMinutes: 1,
}

export class DeleteOwnCommunityPostUseCase extends CommunityUseCaseBase {
  async execute(params: DeleteOwnCommunityPostParams): Promise<void> {
    const row = await this.findOwned(params.author, params.id)
    await this.persist({
      author: params.author,
      row,
      values: ANONYMIZED_VALUES,
      event: POST_EVENT.ARCHIVED,
    })
  }
}

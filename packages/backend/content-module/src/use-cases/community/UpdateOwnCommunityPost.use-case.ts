/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Editar um post publicado no modo `before` NÃO mexe no texto no ar: a edição vira `pendingRevision`
 * até a equipe aprovar. Nos outros casos (rascunho, em análise, recusado, ou `after`) vale o texto vivo.
 */

import {
  COMMUNITY_MODERATION,
  COMMUNITY_REVISION_STATE,
  POST_EVENT,
  POST_STATUS,
  updateCommunityPostSchema,
  type CommunityPost,
  type CommunityRevision,
  type ContentSettings,
} from '@adatechnology/content-contracts'

import type { NewPostRow, PostRow } from '../../schema/schema'
import { notifyCommunityPostSubmitted } from '../../shared/notifyCommunityPostSubmitted'
import { readPendingRevision, toCommunityPost } from '../../shared/toContract'
import type { UpdateOwnCommunityPostParams } from '../types/community.types'
import { CommunityUseCaseBase } from './CommunityUseCaseBase'

type ParsedUpdate = ReturnType<typeof updateCommunityPostSchema.parse>

export class UpdateOwnCommunityPostUseCase extends CommunityUseCaseBase {
  async execute(params: UpdateOwnCommunityPostParams): Promise<CommunityPost> {
    const { author, id } = params
    const input = updateCommunityPostSchema.parse(params.input)
    const row = await this.findOwned(author, id)
    const settings = await this.getSettings(author.companyId)
    const sources =
      input.body === undefined ? undefined : await this.assertBodyImages({ author, body: input.body, settings })

    const isPublished = row.status === POST_STATUS.PUBLISHED
    const isRevision = isPublished && settings.communityModeration === COMMUNITY_MODERATION.BEFORE
    const openRevision = readPendingRevision(row)
    const values = isRevision ? this.revisionValues(row, input) : this.liveValues(row, input, sources)
    const updated = await this.persist({ author, row, values, event: POST_EVENT.UPDATED })

    // Revisão que a equipe já tem na fila não gera um novo aviso a cada rascunho do autor.
    const isAlreadyQueued = isRevision && openRevision?.state === COMMUNITY_REVISION_STATE.PENDING
    if (isPublished && !isAlreadyQueued) await this.notifyRevision({ row: updated, settings })
    return toCommunityPost(updated)
  }

  private liveValues(row: PostRow, input: ParsedUpdate, sources: readonly string[] | undefined): Partial<NewPostRow> {
    // Edição ao vivo vale como a versão final: uma revisão esquecida não pode ser aprovada por cima dela.
    const values: Partial<NewPostRow> = readPendingRevision(row) ? { pendingRevision: null } : {}
    if (input.title !== undefined) values.title = input.title
    if (input.excerpt !== undefined) values.excerpt = input.excerpt || null
    if (input.displayName !== undefined) values.authorDisplayName = input.displayName
    if (input.body !== undefined) {
      values.body = input.body
      values.readingTimeMinutes = this.readingTime(input.body)
      values.coverImageUrl = sources?.[0] ?? null
    }
    return values
  }

  /** O nome exibido não entra na revisão (o contrato dela não o carrega): trocar o nome de um post no ar passa pela equipe numa próxima fase. */
  private revisionValues(row: PostRow, input: ParsedUpdate): Partial<NewPostRow> {
    // A edição parte da revisão aberta (pendente ou recusada), não do texto no ar: senão o autor perderia o que já escreveu.
    const base: Pick<CommunityRevision, 'title' | 'excerpt' | 'body'> = readPendingRevision(row) ?? row
    const now = this.now()
    const revision: CommunityRevision = {
      title: input.title ?? base.title,
      excerpt: input.excerpt === undefined ? base.excerpt : input.excerpt || null,
      body: input.body ?? base.body,
      state: COMMUNITY_REVISION_STATE.PENDING,
      submittedAt: now.toISOString(),
    }
    return { pendingRevision: revision, submittedAt: now, reviewNote: null }
  }

  private async notifyRevision(params: { readonly row: PostRow; readonly settings: ContentSettings }): Promise<void> {
    await notifyCommunityPostSubmitted(this.dependencies, {
      companyId: params.row.companyId,
      postId: params.row.id,
      authorAccountId: params.row.authorAccountId ?? '',
      kind: 'revision',
      moderation: params.settings.communityModeration,
    })
  }
}

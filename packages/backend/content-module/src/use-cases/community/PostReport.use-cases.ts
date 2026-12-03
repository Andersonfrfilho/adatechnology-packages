/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Denúncia de leitor sobre post da comunidade no ar. Não guarda IP nem identidade de quem denunciou.
 */

import {
  createPostReportSchema,
  listPostReportsQuerySchema,
  POST_ORIGIN,
  PostNotFoundError,
  ReportNotFoundError,
  type Paginated,
  type PostReport,
  type PostReportWithPost,
} from '@adatechnology/content-contracts'

import { notifyPostReported } from '../../shared/notifyPostReported'
import { toPagination, toPostReport, toPostReportWithPost } from '../../shared/toContract'
import { PostUseCaseBase } from '../Post.use-cases'
import type {
  CommunityDependencies,
  CreatePostReportParams,
  ListPostReportsParams,
  ResolvePostReportParams,
} from '../types/community.types'

abstract class PostReportUseCaseBase extends PostUseCaseBase {
  constructor(protected override readonly dependencies: CommunityDependencies) {
    super(dependencies)
  }
}

export class CreatePostReportUseCase extends PostReportUseCaseBase {
  /** Só post da comunidade e público: qualquer outro caso é 404, para não revelar rascunho nem post da equipe. */
  async execute(params: CreatePostReportParams): Promise<PostReport> {
    const { reason } = createPostReportSchema.parse(params.input)
    const { companyId, postId } = params
    const now = this.now()
    const post = await this.dependencies.posts.findPublicById({ companyId, id: postId, now })
    if (!post || post.origin !== POST_ORIGIN.COMMUNITY) throw new PostNotFoundError(postId)
    const row = await this.dependencies.community.createReport({ companyId, postId, reason, now })
    await notifyPostReported(this.dependencies, { companyId, postId, reportId: row.id })
    return toPostReport(row)
  }
}

export class ListPostReportsUseCase extends PostReportUseCaseBase {
  async execute(params: ListPostReportsParams): Promise<Paginated<PostReportWithPost>> {
    const { companyId, ...rawQuery } = params
    const query = listPostReportsQuerySchema.parse(rawQuery)
    const page = await this.dependencies.community.listReports({ companyId, ...query })
    return {
      data: page.rows.map(toPostReportWithPost),
      pagination: toPagination({ total: page.total, page: query.page, pageSize: query.pageSize }),
    }
  }
}

export class ResolvePostReportUseCase extends PostReportUseCaseBase {
  /** Idempotente: resolver de novo devolve a denúncia como já estava. */
  async execute(params: ResolvePostReportParams): Promise<PostReport> {
    const row = await this.dependencies.community.resolveReport({ ...params, now: this.now() })
    if (!row) throw new ReportNotFoundError(params.id)
    return toPostReport(row)
  }
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Porta de entrada de toda requisição de comunidade: sem sessão é 401 e conta inelegível é 403.
 * A elegibilidade é conferida em TODA chamada, porque pode ser perdida depois da criação do post.
 */

import { CommunityAuthorNotEligibleError, CommunityUnauthenticatedError } from '@adatechnology/content-contracts'

import type {
  CommunityAuthorContext,
  CommunityDependencies,
  ResolveCommunityAuthorParams,
} from '../types/community.types'

export class ResolveCommunityAuthorUseCase {
  constructor(private readonly dependencies: CommunityDependencies) {}

  async execute(params: ResolveCommunityAuthorParams): Promise<CommunityAuthorContext> {
    const port = this.dependencies.communityAuthor
    const identity = await port.resolveAuthor({ headers: params.headers })
    if (!identity) throw new CommunityUnauthenticatedError()
    const eligibility = await port.checkEligibility({ companyId: identity.companyId, accountId: identity.accountId })
    if (!eligibility.eligible) throw new CommunityAuthorNotEligibleError()
    return {
      companyId: identity.companyId,
      accountId: identity.accountId,
      defaultDisplayName: identity.defaultDisplayName,
      ...(eligibility.referenceMonth ? { referenceMonth: eligibility.referenceMonth } : {}),
    }
  }
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Porta de entrada de toda requisição de comunidade: sem sessão é 401. Escrever (criar, editar, enviar,
 * subir foto) exige conta elegível (403 se não); ler, listar e excluir o que já é do autor só exige a sessão,
 * para quem perdeu a elegibilidade (ex.: apagou os dados) ainda poder ver e remover as próprias histórias.
 * A elegibilidade é conferida em TODA chamada de escrita, porque pode ser perdida depois da criação do post.
 */

import { CommunityAuthorNotEligibleError, CommunityUnauthenticatedError } from '@adatechnology/content-contracts'

import type {
  CommunityAuthorContext,
  CommunityDependencies,
  ResolveCommunityAuthorParams,
} from '../types/community.types'

export class ResolveCommunityAuthorUseCase {
  constructor(private readonly dependencies: CommunityDependencies) {}

  /** Sessão válida, sem olhar elegibilidade: serve às rotas de leitura e de exclusão do próprio conteúdo. */
  async resolveSession(params: ResolveCommunityAuthorParams): Promise<CommunityAuthorContext> {
    const identity = await this.dependencies.communityAuthor.resolveAuthor({ headers: params.headers })
    if (!identity) throw new CommunityUnauthenticatedError()
    return {
      companyId: identity.companyId,
      accountId: identity.accountId,
      defaultDisplayName: identity.defaultDisplayName,
    }
  }

  async execute(params: ResolveCommunityAuthorParams): Promise<CommunityAuthorContext> {
    const session = await this.resolveSession(params)
    const eligibility = await this.dependencies.communityAuthor.checkEligibility({
      companyId: session.companyId,
      accountId: session.accountId,
    })
    if (!eligibility.eligible) throw new CommunityAuthorNotEligibleError()
    return { ...session, ...(eligibility.referenceMonth ? { referenceMonth: eligibility.referenceMonth } : {}) }
  }
}

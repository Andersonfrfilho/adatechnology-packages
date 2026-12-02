/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { contentSettingsSchema, type ContentSettings } from '@adatechnology/content-contracts'

import { PostUseCaseBase } from '../Post.use-cases'
import type { CommunityDependencies, UpdateContentSettingsParams } from '../types/community.types'

abstract class ContentSettingsUseCaseBase extends PostUseCaseBase {
  constructor(protected override readonly dependencies: CommunityDependencies) {
    super(dependencies)
  }
}

export class GetContentSettingsUseCase extends ContentSettingsUseCaseBase {
  /** Sem linha da empresa, o padrão do contracts. */
  execute(params: { readonly companyId: string }): Promise<ContentSettings> {
    return this.dependencies.community.getSettings(params)
  }
}

export class UpdateContentSettingsUseCase extends ContentSettingsUseCaseBase {
  /** Vale para os próximos envios: o que já está em análise ou no ar não muda de estado. */
  async execute(params: UpdateContentSettingsParams): Promise<ContentSettings> {
    const settings = contentSettingsSchema.parse(params.input)
    return this.dependencies.community.upsertSettings({ companyId: params.companyId, settings, now: this.now() })
  }
}

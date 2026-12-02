/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityModeration } from '@adatechnology/content-contracts'

import { useContentText } from '../providers/ContentProvider'

export type CommunityPublicNoticeProps = {
  /** Ausente: o aviso diz que fica público, mas não promete quando. */
  readonly moderation?: CommunityModeration | undefined
}

/** Aviso visível no topo do editor (não escondido nos termos): o que o hóspede escreve vai a público. */
export function CommunityPublicNotice({ moderation }: CommunityPublicNoticeProps) {
  const { messages } = useContentText()
  const timing =
    moderation === 'after'
      ? messages.storiesPublicNoticeAfter
      : moderation === 'before'
        ? messages.storiesPublicNoticeBefore
        : undefined
  return (
    <p className="adc-notice adc-story__public-notice" role="note">
      {messages.storiesPublicNotice}
      {timing ? ` ${timing}` : ''}
    </p>
  )
}

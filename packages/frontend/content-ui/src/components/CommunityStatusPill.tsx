/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityPostStatus } from '@adatechnology/content-contracts'
import { CircleCheck, CircleX, Hourglass, PencilLine, type LucideIcon } from 'lucide-react'

import { getCommunityPostView } from '../lib/communityStatus'
import { useContentText } from '../providers/ContentProvider'

const STATUS_ICONS: Readonly<Record<CommunityPostStatus, LucideIcon>> = {
  draft: PencilLine,
  pending_review: Hourglass,
  published: CircleCheck,
  rejected: CircleX,
}

export type CommunityStatusPillProps = {
  readonly status: CommunityPostStatus
}

/** Estado do post do hóspede: ícone + palavra + cor, as mesmas cores das pílulas do painel. */
export function CommunityStatusPill({ status }: CommunityStatusPillProps) {
  const { messages } = useContentText()
  const Icon = STATUS_ICONS[status]
  const { statusLabelKey } = getCommunityPostView({ status, reviewNote: null, pendingRevision: null })
  return (
    <span className={`adc-badge adc-chip--${status}`}>
      <Icon aria-hidden="true" className="adc-icon" />
      {messages[statusLabelKey]}
    </span>
  )
}

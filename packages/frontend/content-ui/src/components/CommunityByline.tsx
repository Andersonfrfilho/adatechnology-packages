/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PublicPost } from '@adatechnology/content-contracts'

import { formatReferenceMonth } from '../lib/communityAuthor'
import { useContentText } from '../providers/ContentProvider'

export type CommunityBylineProps = {
  readonly author: NonNullable<PublicPost['communityAuthor']>
}

/** Selo "Hóspede", nome de exibição e mês da estadia — nada que identifique a pessoa além disso. */
export function CommunityByline({ author }: CommunityBylineProps) {
  const { messages, locale, format } = useContentText()
  const month = formatReferenceMonth(author.referenceMonth, locale)

  return (
    <>
      <span className="adc-badge adc-badge--community">{messages.communityBadge}</span>
      <span aria-hidden="true"> · </span>
      {format('byCommunityAuthor', { name: author.displayName })}
      {month && (
        <>
          <span aria-hidden="true"> · </span>
          {format('stayMonth', { month })}
        </>
      )}
    </>
  )
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityRevision, Post } from '@adatechnology/content-contracts'

import { useContentText } from '../providers/ContentProvider'
import { COMMUNITY_MARKDOWN_PROPS, MarkdownContent } from './MarkdownContent'

export type CommunityRevisionCompareProps = {
  readonly post: Pick<Post, 'title' | 'body' | 'status'>
  readonly revision: CommunityRevision
}

/** Versão no ar ao lado da edição proposta: a equipe vê o que muda antes de aprovar. */
export function CommunityRevisionCompare({ post, revision }: CommunityRevisionCompareProps) {
  const { messages } = useContentText()
  return (
    <div className="adc-compare">
      <section className="adc-compare__side" aria-label={messages.reviewCurrent}>
        <h3 className="adc-compare__title">{messages.reviewCurrent}</h3>
        <p className="adc-compare__post-title">{post.title}</p>
        <MarkdownContent markdown={post.body} headingLevelOffset={2} {...COMMUNITY_MARKDOWN_PROPS} />
      </section>
      <section className="adc-compare__side adc-compare__side--proposed" aria-label={messages.reviewProposed}>
        <h3 className="adc-compare__title">{messages.reviewProposed}</h3>
        <p className="adc-compare__post-title">{revision.title}</p>
        <MarkdownContent markdown={revision.body} headingLevelOffset={2} {...COMMUNITY_MARKDOWN_PROPS} />
      </section>
    </div>
  )
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityPost } from '@adatechnology/content-contracts'

import { useContentText } from '../providers/ContentProvider'
import { CommunityStoryItem } from './CommunityStoryItem'

export type StoriesListProps = {
  readonly rows: readonly CommunityPost[]
  readonly onEdit: (post: CommunityPost) => void
  readonly onDelete: (post: CommunityPost) => void
}

export function StoriesList({ rows, onEdit, onDelete }: StoriesListProps) {
  const { messages } = useContentText()
  if (rows.length === 0) return <p className="adc-state">{messages.storiesEmpty}</p>
  return (
    <ul className="adc-stories__list">
      {rows.map((post) => (
        <CommunityStoryItem key={post.id} post={post} onEdit={onEdit} onDelete={onDelete} />
      ))}
    </ul>
  )
}

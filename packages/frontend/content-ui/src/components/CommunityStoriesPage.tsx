/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * "Minhas histórias" na área do hóspede: lista dos próprios posts ↔ editor. O host só monta a tela
 * (e a esconde de conta não elegível); a API recusa o resto.
 */

import type { CommunityPost } from '@adatechnology/content-contracts'
import { useState } from 'react'

import { useAsyncResource } from '../hooks/useAsyncResource'
import { useCommunityApi } from '../providers/ContentProvider'
import { AsyncGate } from './AsyncGate'
import { CommunityStoryEditor } from './CommunityStoryEditor'
import { DeleteStoryDialog } from './DeleteStoryDialog'
import { StoriesHeader } from './StoriesHeader'
import { StoriesList } from './StoriesList'

export type CommunityStoriesPageProps = {
  readonly pageSize?: number
}

type StoriesView = { readonly kind: 'list' } | { readonly kind: 'editor'; readonly postId?: string }

export function CommunityStoriesPage({ pageSize = 50 }: CommunityStoriesPageProps) {
  const api = useCommunityApi()
  const [view, setView] = useState<StoriesView>({ kind: 'list' })
  const [toDelete, setToDelete] = useState<CommunityPost | undefined>()
  const posts = useAsyncResource(() => api.listOwnPosts({ pageSize }), `own-${view.kind}`)

  if (view.kind === 'editor') {
    return (
      <CommunityStoryEditor
        key={view.postId ?? 'new'}
        {...(view.postId ? { postId: view.postId } : {})}
        onClose={() => setView({ kind: 'list' })}
      />
    )
  }

  return (
    <section className="adc-root adc-stories">
      <StoriesHeader onNew={() => setView({ kind: 'editor' })} />

      <AsyncGate resource={posts}>
        <StoriesList
          rows={posts.data?.data ?? []}
          onEdit={(target) => setView({ kind: 'editor', postId: target.id })}
          onDelete={setToDelete}
        />
      </AsyncGate>

      {toDelete && (
        <DeleteStoryDialog post={toDelete} onClose={() => setToDelete(undefined)} onDeleted={posts.reload} />
      )}
    </section>
  )
}

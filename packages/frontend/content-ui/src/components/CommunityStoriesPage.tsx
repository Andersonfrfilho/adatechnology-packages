/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * "Minhas histórias" na área do hóspede: lista dos próprios posts ↔ editor. O host só monta a tela
 * (e a esconde de conta não elegível); a API recusa o resto.
 */

import type { CommunityPost } from '@adatechnology/content-contracts'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { useAsyncResource } from '../hooks/useAsyncResource'
import { communityErrorMessage, type CommunityErrorMessage } from '../lib/communityAuthor'
import { useCommunityApi, useContentText } from '../providers/ContentProvider'
import { ActionDialog } from './ActionDialog'
import { CommunityStoryEditor } from './CommunityStoryEditor'
import { CommunityStoryItem } from './CommunityStoryItem'

export type CommunityStoriesPageProps = {
  readonly pageSize?: number
}

type StoriesView = { readonly kind: 'list' } | { readonly kind: 'editor'; readonly postId?: string }

export function CommunityStoriesPage({ pageSize = 50 }: CommunityStoriesPageProps) {
  const api = useCommunityApi()
  const { messages, format } = useContentText()
  const [view, setView] = useState<StoriesView>({ kind: 'list' })
  const [toDelete, setToDelete] = useState<CommunityPost | undefined>()
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<CommunityErrorMessage | undefined>()
  const posts = useAsyncResource(() => api.listOwnPosts({ pageSize }), `own-${view.kind}`)

  async function handleDelete(): Promise<void> {
    if (!toDelete) return
    setIsDeleting(true)
    try {
      await api.deletePost(toDelete.id)
      setToDelete(undefined)
      posts.reload()
    } catch (caught) {
      setDeleteError(communityErrorMessage(caught))
    } finally {
      setIsDeleting(false)
    }
  }

  if (view.kind === 'editor') {
    return (
      <CommunityStoryEditor
        key={view.postId ?? 'new'}
        {...(view.postId ? { postId: view.postId } : {})}
        onClose={() => setView({ kind: 'list' })}
      />
    )
  }

  const rows = posts.data?.data ?? []
  return (
    <section className="adc-root adc-stories">
      <header className="adc-toolbar">
        <h2 className="adc-title">{messages.storiesTitle}</h2>
        <button type="button" className="adc-button adc-button--primary" onClick={() => setView({ kind: 'editor' })}>
          <Plus aria-hidden="true" className="adc-icon" />
          {messages.storiesNew}
        </button>
      </header>

      {posts.error !== undefined && !posts.isLoading ? (
        <div className="adc-state adc-state--error" role="alert">
          {messages.loadError}
          <button type="button" className="adc-button" onClick={posts.reload}>
            {messages.retry}
          </button>
        </div>
      ) : posts.isLoading && !posts.data ? (
        <p className="adc-state" role="status">
          {messages.loading}
        </p>
      ) : rows.length === 0 ? (
        <p className="adc-state">{messages.storiesEmpty}</p>
      ) : (
        <ul className="adc-stories__list">
          {rows.map((post) => (
            <CommunityStoryItem
              key={post.id}
              post={post}
              onEdit={(target) => setView({ kind: 'editor', postId: target.id })}
              onDelete={(target) => {
                setDeleteError(undefined)
                setToDelete(target)
              }}
            />
          ))}
        </ul>
      )}

      {toDelete && (
        <ActionDialog
          title={messages.storiesDeleteTitle}
          confirmLabel={messages.storiesDeleteAction}
          confirmIcon={<Trash2 aria-hidden="true" className="adc-icon" />}
          isBusy={isDeleting}
          error={deleteError ? format(deleteError.key, deleteError.values) : undefined}
          onClose={() => setToDelete(undefined)}
          onConfirm={() => void handleDelete()}
        >
          <p>{format('storiesDeleteConfirm', { title: toDelete.title })}</p>
        </ActionDialog>
      )}
    </section>
  )
}

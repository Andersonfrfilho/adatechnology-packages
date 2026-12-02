/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Estado do editor de "Minhas histórias": rascunho, salvar, enviar (com aceite dos termos) e envio de fotos.
 */

import type { CommunityPost } from '@adatechnology/content-contracts'
import { useEffect, useState } from 'react'

import { communityErrorMessage, type CommunityErrorMessage } from '../lib/communityAuthor'
import { canSubmitCommunityPost } from '../lib/communityStatus'
import { useCommunityApi } from '../providers/ContentProvider'
import { useAsyncResource } from './useAsyncResource'
import { COVER_MAX_BYTES, COVER_MIME_TYPES, type UploadImageResult } from './usePostEditor'

export type StoryDraft = {
  readonly title: string
  readonly displayName: string
  readonly body: string
}

export type StoryFeedback = 'saved' | 'submitted' | 'publishedNow'
export type StoryBusy = 'idle' | 'saving' | 'submitting'

function draftFromPost(post: CommunityPost): StoryDraft {
  return { title: post.title, displayName: post.displayName, body: post.body }
}

export function useCommunityStoryEditor(params: {
  readonly postId?: string
  readonly onChanged?: (post: CommunityPost) => void
}) {
  const api = useCommunityApi()
  const emptyDraft: StoryDraft = { title: '', displayName: api.defaultDisplayName ?? '', body: '' }
  const [post, setPost] = useState<CommunityPost | undefined>()
  const [draft, setDraft] = useState<StoryDraft>(emptyDraft)
  const [baseline, setBaseline] = useState<StoryDraft>(emptyDraft)
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false)
  const [hasTriedSave, setHasTriedSave] = useState(false)
  const [busy, setBusy] = useState<StoryBusy>('idle')
  const [feedback, setFeedback] = useState<StoryFeedback | undefined>()
  const [error, setError] = useState<CommunityErrorMessage | undefined>()
  const loaded = useAsyncResource(
    () => (params.postId ? api.getOwnPost(params.postId) : Promise.resolve(undefined)),
    `story-${params.postId ?? 'new'}`,
  )
  const limits = useAsyncResource(() => (api.getLimits ? api.getLimits() : Promise.resolve(undefined)), 'limits')

  useEffect(() => {
    if (!loaded.data) return
    setPost(loaded.data)
    setDraft(draftFromPost(loaded.data))
    setBaseline(draftFromPost(loaded.data))
  }, [loaded.data])

  const errors = {
    title: hasTriedSave && draft.title.trim().length === 0,
    body: hasTriedSave && draft.body.trim().length === 0,
  }
  const isValid = draft.title.trim().length > 0 && draft.body.trim().length > 0
  const canSubmit = post === undefined || canSubmitCommunityPost(post.status)

  function update<TKey extends keyof StoryDraft>(key: TKey, value: StoryDraft[TKey]): void {
    setDraft((current) => ({ ...current, [key]: value }))
    setFeedback(undefined)
  }

  async function persist(): Promise<CommunityPost | undefined> {
    setHasTriedSave(true)
    if (!isValid) return undefined
    const displayName = draft.displayName.trim()
    const input = { title: draft.title.trim(), body: draft.body, ...(displayName ? { displayName } : {}) }
    const saved = post ? await api.updatePost(post.id, input) : await api.createPost(input)
    setPost(saved)
    setBaseline(draft)
    params.onChanged?.(saved)
    return saved
  }

  async function run(kind: Exclude<StoryBusy, 'idle'>, work: () => Promise<StoryFeedback | undefined>): Promise<void> {
    setBusy(kind)
    setError(undefined)
    try {
      setFeedback(await work())
    } catch (caught) {
      setError(communityErrorMessage(caught))
    } finally {
      setBusy('idle')
    }
  }

  const save = () => run('saving', async () => ((await persist()) ? 'saved' : undefined))

  const submit = () =>
    run('submitting', async () => {
      const saved = await persist()
      if (!saved || !hasAcceptedTerms) return undefined
      if (!canSubmitCommunityPost(saved.status)) return 'saved'
      const sent = await api.submitPost({ id: saved.id, termsAccepted: true })
      setPost(sent)
      setHasAcceptedTerms(false)
      params.onChanged?.(sent)
      return sent.status === 'published' ? 'publishedNow' : 'submitted'
    })

  async function uploadImage(file: File): Promise<UploadImageResult> {
    if (!COVER_MIME_TYPES.includes(file.type)) return { error: 'coverInvalidType' }
    if (file.size > COVER_MAX_BYTES) return { error: 'coverTooLarge' }
    try {
      return { url: (await api.uploadImage(file)).url }
    } catch {
      return { error: 'coverUploadError' }
    }
  }

  return {
    post,
    draft,
    update,
    errors,
    busy,
    feedback,
    error,
    canSubmit,
    hasAcceptedTerms,
    setHasAcceptedTerms,
    isLoading: Boolean(params.postId) && loaded.isLoading && !post,
    isDirty: JSON.stringify(draft) !== JSON.stringify(baseline),
    maxImages: limits.data?.maxImagesPerPost,
    save,
    submit,
    uploadImage,
  }
}

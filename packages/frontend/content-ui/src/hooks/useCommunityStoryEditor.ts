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
import type { CommunityContentProvider } from '../providers/types'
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

const isValidDraft = (draft: StoryDraft): boolean => draft.title.trim().length > 0 && draft.body.trim().length > 0

function draftErrors(draft: StoryDraft, hasTriedSave: boolean): { readonly title: boolean; readonly body: boolean } {
  return {
    title: hasTriedSave && draft.title.trim().length === 0,
    body: hasTriedSave && draft.body.trim().length === 0,
  }
}

async function uploadStoryImage(api: CommunityContentProvider, file: File): Promise<UploadImageResult> {
  if (!COVER_MIME_TYPES.includes(file.type)) return { error: 'coverInvalidType' }
  if (file.size > COVER_MAX_BYTES) return { error: 'coverTooLarge' }
  try {
    return { url: (await api.uploadImage(file)).url }
  } catch {
    return { error: 'coverUploadError' }
  }
}

/** Rascunho + post carregado: o que está na tela e o que já foi salvo. */
function useStoryDraft(postId: string | undefined) {
  const api = useCommunityApi()
  const empty: StoryDraft = { title: '', displayName: api.defaultDisplayName ?? '', body: '' }
  const [post, setPost] = useState<CommunityPost | undefined>()
  const [draft, setDraft] = useState<StoryDraft>(empty)
  const [baseline, setBaseline] = useState<StoryDraft>(empty)
  const loaded = useAsyncResource(
    () => (postId ? api.getOwnPost(postId) : Promise.resolve(undefined)),
    `story-${postId ?? 'new'}`,
  )

  useEffect(() => {
    if (!loaded.data) return
    setPost(loaded.data)
    setDraft(draftFromPost(loaded.data))
    setBaseline(draftFromPost(loaded.data))
  }, [loaded.data])

  return {
    post,
    draft,
    setPost,
    setDraft,
    markSaved: () => setBaseline(draft),
    isLoading: Boolean(postId) && loaded.isLoading && !post,
    isDirty: JSON.stringify(draft) !== JSON.stringify(baseline),
  }
}

type StoryState = ReturnType<typeof useStoryDraft>

/** Ocupado, retorno visível e erro de uma ação por vez. */
function useStoryRun() {
  const [busy, setBusy] = useState<StoryBusy>('idle')
  const [feedback, setFeedback] = useState<StoryFeedback | undefined>()
  const [error, setError] = useState<CommunityErrorMessage | undefined>()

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
  return { busy, feedback, error, run, clearFeedback: () => setFeedback(undefined) }
}

/** Salvar e enviar o rascunho (o envio só acontece com o aceite dos termos). */
function useStoryActions(state: StoryState, onChanged: ((post: CommunityPost) => void) | undefined) {
  const api = useCommunityApi()
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false)
  const [hasTriedSave, setHasTriedSave] = useState(false)
  const { run, ...runState } = useStoryRun()
  const { draft, post } = state

  async function persist(): Promise<CommunityPost | undefined> {
    setHasTriedSave(true)
    if (!isValidDraft(draft)) return undefined
    const displayName = draft.displayName.trim()
    const input = { title: draft.title.trim(), body: draft.body, ...(displayName ? { displayName } : {}) }
    const saved = post ? await api.updatePost(post.id, input) : await api.createPost(input)
    state.setPost(saved)
    state.markSaved()
    onChanged?.(saved)
    return saved
  }

  async function sendSaved(saved: CommunityPost): Promise<StoryFeedback | undefined> {
    if (!hasAcceptedTerms) return undefined
    if (!canSubmitCommunityPost(saved.status)) return 'saved'
    const sent = await api.submitPost({ id: saved.id, termsAccepted: true })
    state.setPost(sent)
    setHasAcceptedTerms(false)
    onChanged?.(sent)
    return sent.status === 'published' ? 'publishedNow' : 'submitted'
  }

  return {
    ...runState,
    hasAcceptedTerms,
    setHasAcceptedTerms,
    errors: draftErrors(draft, hasTriedSave),
    save: () => run('saving', async () => ((await persist()) ? 'saved' : undefined)),
    submit: () => run('submitting', async () => sendIfSaved(await persist(), sendSaved)),
  }
}

const sendIfSaved = async (
  saved: CommunityPost | undefined,
  send: (post: CommunityPost) => Promise<StoryFeedback | undefined>,
): Promise<StoryFeedback | undefined> => (saved ? send(saved) : undefined)

export function useCommunityStoryEditor(params: {
  readonly postId?: string
  readonly onChanged?: (post: CommunityPost) => void
}) {
  const api = useCommunityApi()
  const state = useStoryDraft(params.postId)
  const actions = useStoryActions(state, params.onChanged)
  const limits = useAsyncResource(() => (api.getLimits ? api.getLimits() : Promise.resolve(undefined)), 'limits')
  const { clearFeedback, ...rest } = actions

  function update<TKey extends keyof StoryDraft>(key: TKey, value: StoryDraft[TKey]): void {
    state.setDraft((current) => ({ ...current, [key]: value }))
    clearFeedback()
  }

  return {
    ...rest,
    post: state.post,
    draft: state.draft,
    isLoading: state.isLoading,
    isDirty: state.isDirty,
    canSubmit: state.post === undefined || canSubmitCommunityPost(state.post.status),
    maxImages: limits.data?.maxImagesPerPost,
    update,
    uploadImage: (file: File) => uploadStoryImage(api, file),
  }
}

export type StoryEditorState = ReturnType<typeof useCommunityStoryEditor>

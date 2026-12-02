/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ContentSettings } from '@adatechnology/content-contracts'
import { useEffect, useState } from 'react'

import { useContentAdminApi } from '../providers/ContentProvider'
import { useAsyncResource } from './useAsyncResource'

export type SettingsSaveState = 'idle' | 'saving' | 'saved' | 'error'

/** Carrega as configurações, guarda a edição e salva; qualquer mudança limpa o aviso anterior. */
export function useCommunitySettings() {
  const api = useContentAdminApi()
  const loaded = useAsyncResource<ContentSettings | undefined>(
    () => (api.getSettings ? api.getSettings() : Promise.resolve(undefined)),
    'community-settings',
  )
  const [draft, setDraft] = useState<ContentSettings | undefined>()
  const [saveState, setSaveState] = useState<SettingsSaveState>('idle')

  useEffect(() => setDraft(loaded.data), [loaded.data])

  function update(patch: Partial<ContentSettings>): void {
    setDraft((current) => (current ? { ...current, ...patch } : current))
    setSaveState('idle')
  }

  async function save(): Promise<void> {
    if (!draft || !api.updateSettings) return
    setSaveState('saving')
    try {
      setDraft(await api.updateSettings(draft))
      setSaveState('saved')
    } catch {
      setSaveState('error')
    }
  }

  return { draft, update, save, saveState, loadError: loaded.error, isLoading: loaded.isLoading, reload: loaded.reload }
}

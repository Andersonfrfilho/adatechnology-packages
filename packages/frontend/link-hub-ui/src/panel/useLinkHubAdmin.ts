/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { HubLink } from '@adatechnology/link-hub-contracts'
import { useCallback, useEffect, useState } from 'react'

import type { LinkHubAdminApi } from '../api/linkHubApi.types'
import { draftToInput, type LinkDraft } from '../lib/linkDraft'
import { moveItem } from '../lib/moveItem'
import type { LinkHubPanelLabels } from '../locales/panelLabels'

export type LinkHubNotice = { readonly kind: 'success' | 'error'; readonly text: string }
export type LinkHubLoadState = 'loading' | 'ready' | 'error'

/** Panel state: load, save, remove, switch and reorder, each with a visible notice. */
export function useLinkHubAdmin(params: { readonly api: LinkHubAdminApi; readonly labels: LinkHubPanelLabels }) {
  const { api, labels } = params
  const [links, setLinks] = useState<HubLink[]>([])
  const [loadState, setLoadState] = useState<LinkHubLoadState>('loading')
  const [notice, setNotice] = useState<LinkHubNotice>()

  const reload = useCallback(async () => {
    setLoadState('loading')
    try {
      setLinks(await api.listLinks())
      setLoadState('ready')
    } catch {
      setLoadState('error')
    }
  }, [api])

  useEffect(() => {
    void reload()
  }, [reload])

  async function run(params: { readonly action: () => Promise<void>; readonly successText: string }): Promise<boolean> {
    try {
      await params.action()
      setNotice({ kind: 'success', text: params.successText })
      return true
    } catch (error) {
      const message =
        error instanceof Error && error.message && !error.message.startsWith('HTTP') ? error.message : labels.failed
      setNotice({ kind: 'error', text: message })
      return false
    }
  }

  const save = (draft: LinkDraft, id?: string) =>
    run({
      successText: labels.saved,
      action: async () => {
        const input = draftToInput(draft)
        const saved = id ? await api.updateLink({ id, input }) : await api.createLink(input)
        setLinks((current) => (id ? current.map((link) => (link.id === id ? saved : link)) : [...current, saved]))
      },
    })

  const remove = (id: string) =>
    run({
      successText: labels.removed,
      action: async () => {
        await api.removeLink(id)
        setLinks((current) => current.filter((link) => link.id !== id))
      },
    })

  const setEnabled = (id: string, isEnabled: boolean) =>
    run({
      successText: labels.saved,
      action: async () => {
        const saved = await api.updateLink({ id, input: { isEnabled } })
        setLinks((current) => current.map((link) => (link.id === id ? saved : link)))
      },
    })

  const move = (from: number, to: number) => {
    const previous = links
    const next = moveItem({ items: links, from, to })
    if (next.every((link, index) => link.id === previous[index]?.id)) return Promise.resolve(true)
    setLinks(next)
    return run({
      successText: labels.reordered,
      action: async () => {
        try {
          await api.reorderLinks(next.map((link) => link.id))
        } catch (error) {
          setLinks(previous)
          throw error
        }
      },
    })
  }

  return { links, loadState, notice, dismissNotice: () => setNotice(undefined), reload, save, remove, setEnabled, move }
}

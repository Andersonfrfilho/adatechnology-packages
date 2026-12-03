/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

export const COPY_FEEDBACK_MS = 2000

export type CopyState = 'idle' | 'copied' | 'failed'

export function useCopyToClipboard(): { readonly state: CopyState; readonly copy: (text: string) => Promise<void> } {
  const [state, setState] = useState<CopyState>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = useCallback(async (text: string) => {
    clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
    timer.current = setTimeout(() => setState('idle'), COPY_FEEDBACK_MS)
  }, [])

  return { state, copy }
}

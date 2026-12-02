/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Estado do diálogo de fotos: lista editável (ordem, descrição, legenda) e o envio de cada foto
 * (reduz no navegador, envia, 2 por vez). A lista é a fonte da ordem inserida, nunca a chegada.
 */

import { useEffect, useRef, useState } from 'react'

import { reduceImage, ReduceImageError } from '../lib/reduceImage'
import { runWithConcurrency } from '../lib/runWithConcurrency'
import type { ContentMessages } from '../locales'
import type { UploadImageResult } from './usePostEditor'

const UPLOAD_CONCURRENCY = 2

export type PhotoStatus = 'waiting' | 'reducing' | 'uploading' | 'done' | 'error'

export type PhotoItem = {
  readonly id: string
  readonly file: File
  readonly previewUrl: string
  readonly alt: string
  readonly caption: string
  readonly status: PhotoStatus
  readonly url: string
  readonly errorKey: keyof ContentMessages | undefined
}

export type UsePhotoBatchParams = {
  readonly maxImages: number
  readonly onUpload: (file: File) => Promise<UploadImageResult>
  readonly onAllDone: (items: readonly PhotoItem[]) => void
}

const REDUCE_ERROR_KEYS = {
  decode: 'photoErrorDecode',
  unsupported: 'photoErrorEncode',
  tooLarge: 'photoErrorTooLarge',
} as const satisfies Record<ReduceImageError['code'], keyof ContentMessages>

function createItem(file: File): PhotoItem {
  return {
    id: crypto.randomUUID(),
    file,
    previewUrl: URL.createObjectURL(file),
    alt: '',
    caption: '',
    status: 'waiting',
    url: '',
    errorKey: undefined,
  }
}

export function usePhotoBatch({ maxImages, onUpload, onAllDone }: UsePhotoBatchParams) {
  const [items, setItems] = useState<readonly PhotoItem[]>([])
  const [isRunning, setIsRunning] = useState(false)
  const itemsRef = useRef<readonly PhotoItem[]>([])

  useEffect(() => () => itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl)), [])

  function commit(next: readonly PhotoItem[]): void {
    itemsRef.current = next
    setItems(next)
  }

  function patch(id: string, changes: Partial<PhotoItem>): void {
    commit(itemsRef.current.map((item) => (item.id === id ? { ...item, ...changes } : item)))
  }

  /** Devolve quantas fotos não couberam. */
  function addFiles(files: readonly File[]): number {
    const room = Math.max(0, maxImages - itemsRef.current.length)
    commit([...itemsRef.current, ...files.slice(0, room).map(createItem)])
    return files.length - Math.min(files.length, room)
  }

  function remove(id: string): void {
    const removed = itemsRef.current.find((item) => item.id === id)
    if (removed) URL.revokeObjectURL(removed.previewUrl)
    commit(itemsRef.current.filter((item) => item.id !== id))
  }

  function move(id: string, offset: -1 | 1): void {
    const list = [...itemsRef.current]
    const from = list.findIndex((item) => item.id === id)
    const to = from + offset
    if (from < 0 || to < 0 || to >= list.length) return
    list.splice(to, 0, ...list.splice(from, 1))
    commit(list)
  }

  async function processItem(item: PhotoItem): Promise<void> {
    try {
      patch(item.id, { status: 'reducing', errorKey: undefined })
      const reduced = await reduceImage(item.file)
      patch(item.id, { status: 'uploading' })
      const result = await onUpload(reduced)
      if ('error' in result) return patch(item.id, { status: 'error', errorKey: result.error })
      patch(item.id, { status: 'done', url: result.url })
    } catch (error) {
      const errorKey = error instanceof ReduceImageError ? REDUCE_ERROR_KEYS[error.code] : 'coverUploadError'
      patch(item.id, { status: 'error', errorKey })
    }
  }

  async function start(ids?: readonly string[]): Promise<void> {
    const pending = itemsRef.current.filter((item) => item.status !== 'done' && (!ids || ids.includes(item.id)))
    setIsRunning(true)
    await runWithConcurrency(pending, UPLOAD_CONCURRENCY, processItem)
    setIsRunning(false)
    const current = itemsRef.current
    if (current.length > 0 && current.every((item) => item.status === 'done')) onAllDone(current)
  }

  return { items, isRunning, addFiles, remove, move, patch, start }
}

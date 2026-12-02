/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Reduz a foto no navegador antes do envio: celular entrega 3–10 MB e o servidor aceita 1 MiB.
 * A matemática (tamanho final, escada de qualidade) é pura; só `reduceImage` toca no canvas.
 */

export const REDUCED_MAX_BYTES = 1024 * 1024

export type ReductionAttempt = { readonly maxSide: number; readonly quality: number }

/** Primeiro tenta menos qualidade no tamanho cheio; só então diminui o lado maior. */
export const REDUCTION_ATTEMPTS: readonly ReductionAttempt[] = [
  { maxSide: 1600, quality: 0.82 },
  { maxSide: 1600, quality: 0.7 },
  { maxSide: 1600, quality: 0.6 },
  { maxSide: 1280, quality: 0.6 },
]

export type ReduceImageErrorCode = 'decode' | 'unsupported' | 'tooLarge'

export class ReduceImageError extends Error {
  constructor(readonly code: ReduceImageErrorCode) {
    super(code)
    this.name = 'ReduceImageError'
  }
}

export function computeTargetSize(
  width: number,
  height: number,
  maxSide: number,
): { readonly width: number; readonly height: number } {
  const longestSide = Math.max(width, height)
  if (longestSide <= maxSide) return { width, height }
  const scale = maxSide / longestSide
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** Safari/iOS não codifica webp no canvas e devolve png; o JPEG é o reserva que o servidor aceita. */
export const OUTPUT_MIME_TYPES = ['image/webp', 'image/jpeg'] as const
export type OutputMimeType = (typeof OUTPUT_MIME_TYPES)[number]

export function extensionForMime(mime: OutputMimeType): string {
  return mime === 'image/webp' ? 'webp' : 'jpg'
}

export function buildReducedFileName(identifier: string, mime: OutputMimeType = 'image/webp'): string {
  return `${identifier}.${extensionForMime(mime)}`
}

/** O navegador que não sabe o formato pedido devolve outro tipo em vez de falhar. */
export function didEncodeAs(blob: Blob, requested: OutputMimeType): boolean {
  return blob.type === requested
}

async function reduceInMime(
  encode: (attempt: ReductionAttempt, mime: OutputMimeType) => Promise<Blob>,
  mime: OutputMimeType,
  maxBytes: number,
): Promise<'unsupported' | 'tooLarge' | Blob> {
  for (const attempt of REDUCTION_ATTEMPTS) {
    const blob = await encode(attempt, mime)
    if (!didEncodeAs(blob, mime)) return 'unsupported'
    if (blob.size <= maxBytes) return blob
  }
  return 'tooLarge'
}

/** WebP primeiro, JPEG se o formato não existir ou não couber; sem nenhum dos dois, a foto não serve. */
export async function reduceWithLadder(
  encode: (attempt: ReductionAttempt, mime: OutputMimeType) => Promise<Blob>,
  maxBytes: number = REDUCED_MAX_BYTES,
): Promise<{ readonly blob: Blob; readonly mime: OutputMimeType }> {
  let failure: ReduceImageErrorCode = 'unsupported'
  for (const mime of OUTPUT_MIME_TYPES) {
    const outcome = await reduceInMime(encode, mime, maxBytes)
    if (typeof outcome !== 'string') return { blob: outcome, mime }
    if (outcome === 'tooLarge') failure = 'tooLarge'
  }
  throw new ReduceImageError(failure)
}

function encodeBitmap(bitmap: ImageBitmap, attempt: ReductionAttempt, mime: OutputMimeType): Promise<Blob> {
  const { width, height } = computeTargetSize(bitmap.width, bitmap.height, attempt.maxSide)
  return drawAndEncode(bitmap, { width, height, quality: attempt.quality, mime })
}

type EncodeTarget = {
  readonly width: number
  readonly height: number
  readonly quality: number
  readonly mime: OutputMimeType
}

async function drawAndEncode(bitmap: ImageBitmap, target: EncodeTarget): Promise<Blob> {
  const { width, height, quality, mime } = target
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height)
    return canvas.convertToBlob({ type: mime, quality })
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new ReduceImageError('unsupported'))), mime, quality)
  })
}

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new ReduceImageError('decode')
  }
}

export async function reduceImage(file: File): Promise<File> {
  const bitmap = await decode(file)
  try {
    const { blob, mime } = await reduceWithLadder((attempt, outputMime) => encodeBitmap(bitmap, attempt, outputMime))
    return new File([blob], buildReducedFileName(crypto.randomUUID(), mime), { type: mime })
  } finally {
    bitmap.close()
  }
}

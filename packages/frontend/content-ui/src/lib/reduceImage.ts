/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Reduz a foto no navegador antes do envio: celular entrega 3–10 MB e o servidor aceita 1 MiB.
 * A matemática (tamanho final, escada de qualidade) é pura; só `reduceImage` toca no canvas.
 */

export const REDUCED_MAX_BYTES = 1024 * 1024
export const REDUCED_MIME_TYPE = 'image/webp'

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

export function buildReducedFileName(identifier: string): string {
  return `${identifier}.webp`
}

/** Devolve o primeiro resultado dentro do limite; esgotada a escada, a foto não serve. */
export async function reduceWithLadder(
  encode: (attempt: ReductionAttempt) => Promise<Blob>,
  maxBytes: number = REDUCED_MAX_BYTES,
): Promise<Blob> {
  for (const attempt of REDUCTION_ATTEMPTS) {
    const blob = await encode(attempt)
    if (blob.size <= maxBytes) return blob
  }
  throw new ReduceImageError('tooLarge')
}

async function encodeBitmap(bitmap: ImageBitmap, attempt: ReductionAttempt): Promise<Blob> {
  const { width, height } = computeTargetSize(bitmap.width, bitmap.height, attempt.maxSide)
  const blob = await drawAndEncode(bitmap, width, height, attempt.quality)
  if (blob.type !== REDUCED_MIME_TYPE) throw new ReduceImageError('unsupported')
  return blob
}

async function drawAndEncode(bitmap: ImageBitmap, width: number, height: number, quality: number): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height)
    return canvas.convertToBlob({ type: REDUCED_MIME_TYPE, quality })
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, width, height)
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new ReduceImageError('unsupported'))),
      REDUCED_MIME_TYPE,
      quality,
    )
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
    const blob = await reduceWithLadder((attempt) => encodeBitmap(bitmap, attempt))
    return new File([blob], buildReducedFileName(crypto.randomUUID()), { type: REDUCED_MIME_TYPE })
  } finally {
    bitmap.close()
  }
}

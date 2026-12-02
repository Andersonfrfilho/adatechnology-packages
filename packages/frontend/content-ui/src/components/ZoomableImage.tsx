/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ReactNode } from 'react'

import { useOptionalContentText } from '../providers/ContentProvider'
import type { ViewerImage } from '../lib/imageGallery'

export type ZoomableImageProps = {
  readonly image: ViewerImage
  readonly index: number
  readonly total: number
  readonly onOpen: (index: number) => void
}

export function ZoomableImage({ image, index, total, onOpen }: ZoomableImageProps): ReactNode {
  const { format } = useOptionalContentText()
  const openLabel = format('imageOpen', { n: index + 1, total })

  return (
    <button
      type="button"
      className="adc-figure__button"
      aria-label={image.alt ? `${openLabel}: ${image.alt}` : openLabel}
      onClick={() => onOpen(index)}
    >
      <img src={image.src} alt={image.alt} loading="lazy" decoding="async" />
    </button>
  )
}

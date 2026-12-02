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
  /** `trigger` é o botão clicado: o visualizador devolve o foco a ele ao fechar. */
  readonly onOpen: (index: number, trigger: HTMLElement) => void
}

export function ZoomableImage({ image, index, total, onOpen }: ZoomableImageProps): ReactNode {
  const { format } = useOptionalContentText()
  const openLabel = format('imageOpen', { n: index + 1, total })

  return (
    <button
      type="button"
      className="adc-figure__button"
      aria-label={image.alt ? `${openLabel}: ${image.alt}` : openLabel}
      onClick={(event) => onOpen(index, event.currentTarget)}
    >
      <img src={image.src} alt={image.alt} loading="lazy" decoding="async" />
    </button>
  )
}

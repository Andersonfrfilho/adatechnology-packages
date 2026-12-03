/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Compartilhamento por URL simples das redes: nenhum script de terceiro entra na página, nada de
 * rastreamento carregado só por abrir o post.
 */

export const SHARE_NETWORK = {
  WHATSAPP: 'whatsapp',
  FACEBOOK: 'facebook',
  X: 'x',
  LINKEDIN: 'linkedin',
  TELEGRAM: 'telegram',
} as const
export type ShareNetwork = (typeof SHARE_NETWORK)[keyof typeof SHARE_NETWORK]

export const SHARE_NETWORKS: readonly ShareNetwork[] = Object.values(SHARE_NETWORK)

/** Ações do botão que não abrem uma rede; vão ao `onShare` junto com as redes. */
export const SHARE_ACTION = { COPY: 'copy', NATIVE: 'native' } as const
export type ShareAction = (typeof SHARE_ACTION)[keyof typeof SHARE_ACTION]

export type ShareLink = { readonly network: ShareNetwork; readonly href: string }

export type BuildShareLinksParams = {
  readonly url: string
  readonly title: string
  /** Trecho para as redes que aceitam texto além do título. */
  readonly text?: string
  /** Acrescenta `utm_source=<rede>&utm_medium=social&utm_campaign=share`. Padrão: sim. */
  readonly withUtm?: boolean
}

export function appendShareUtm(url: string, network: ShareNetwork): string {
  const hashIndex = url.indexOf('#')
  const base = hashIndex === -1 ? url : url.slice(0, hashIndex)
  const hash = hashIndex === -1 ? '' : url.slice(hashIndex)
  const separator = base.includes('?') ? '&' : '?'
  return `${base}${separator}utm_source=${network}&utm_medium=social&utm_campaign=share${hash}`
}

export function buildShareLinks(params: BuildShareLinksParams): readonly ShareLink[] {
  const { title, text, withUtm = true } = params
  const shareUrl = (network: ShareNetwork): string => (withUtm ? appendShareUtm(params.url, network) : params.url)
  const encodedUrl = (network: ShareNetwork): string => encodeURIComponent(shareUrl(network))
  const encodedText = encodeURIComponent(text ?? title)
  return [
    {
      network: SHARE_NETWORK.WHATSAPP,
      href: `https://wa.me/?text=${encodeURIComponent(`${title} ${shareUrl(SHARE_NETWORK.WHATSAPP)}`)}`,
    },
    {
      network: SHARE_NETWORK.FACEBOOK,
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl(SHARE_NETWORK.FACEBOOK)}`,
    },
    {
      network: SHARE_NETWORK.X,
      href: `https://x.com/intent/post?url=${encodedUrl(SHARE_NETWORK.X)}&text=${encodedText}`,
    },
    {
      network: SHARE_NETWORK.LINKEDIN,
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl(SHARE_NETWORK.LINKEDIN)}`,
    },
    {
      network: SHARE_NETWORK.TELEGRAM,
      href: `https://t.me/share/url?url=${encodedUrl(SHARE_NETWORK.TELEGRAM)}&text=${encodedText}`,
    },
  ]
}

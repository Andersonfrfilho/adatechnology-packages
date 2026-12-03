/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Check, Link2, Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'

import { buildShareLinks, SHARE_ACTION, SHARE_NETWORK, type ShareAction, type ShareNetwork } from '../lib/share'
import { SHARE_BRAND_ICON_PATHS } from '../lib/shareBrandIcons'
import type { ContentMessages } from '../locales'
import { useContentText } from '../providers/ContentProvider'
import { Tooltip } from './Tooltip'

const NETWORK_LABEL: Record<ShareNetwork, keyof ContentMessages> = {
  [SHARE_NETWORK.WHATSAPP]: 'shareWhatsApp',
  [SHARE_NETWORK.FACEBOOK]: 'shareFacebook',
  [SHARE_NETWORK.X]: 'shareX',
  [SHARE_NETWORK.LINKEDIN]: 'shareLinkedIn',
  [SHARE_NETWORK.TELEGRAM]: 'shareTelegram',
}

const COPIED_FEEDBACK_MS = 2000

export type PostShareBarProps = {
  readonly url: string
  readonly title: string
  /** Trecho (resumo) enviado às redes que aceitam texto. Padrão: o título. */
  readonly text?: string
  /** Redes exibidas, na ordem. Padrão: todas. */
  readonly networks?: readonly ShareNetwork[]
  /** Acrescenta UTM (`utm_source=<rede>&utm_medium=social&utm_campaign=share`). Padrão: sim. */
  readonly withUtm?: boolean
  /** Para métrica do host: recebe a rede, ou `copy`/`native`. */
  readonly onShare?: (action: ShareNetwork | ShareAction) => void
}

export function PostShareBar({ url, title, text, networks, withUtm = true, onShare }: PostShareBarProps) {
  const { messages, format } = useContentText()
  const [isCopied, setIsCopied] = useState(false)
  const links = buildShareLinks({ url, title, withUtm, ...(text ? { text } : {}) })
  const visibleLinks = networks
    ? networks.flatMap((network) => links.filter((link) => link.network === network))
    : links
  // Decidido depois de montar: no servidor não há `navigator`, e decidir no render faria o HTML do
  // servidor divergir do primeiro render do cliente (erro de hidratação).
  const [capabilities, setCapabilities] = useState({ canShareNatively: false, canCopy: false })
  useEffect(() => {
    setCapabilities({
      canShareNatively: typeof navigator.share === 'function',
      canCopy: Boolean(navigator.clipboard),
    })
  }, [])
  const { canShareNatively, canCopy } = capabilities

  async function handleCopy(): Promise<void> {
    await navigator.clipboard.writeText(url)
    onShare?.(SHARE_ACTION.COPY)
    setIsCopied(true)
    window.setTimeout(() => setIsCopied(false), COPIED_FEEDBACK_MS)
  }

  function handleNativeShare(): void {
    onShare?.(SHARE_ACTION.NATIVE)
    void navigator.share({ url, title, ...(text ? { text } : {}) }).catch(() => undefined)
  }

  return (
    <div className="adc-share" role="group" aria-label={messages.shareLabel}>
      <span className="adc-label">{messages.shareLabel}</span>
      <div className="adc-share-actions">
        {canShareNatively && (
          <Tooltip text={messages.shareNative}>
            <button type="button" className="adc-button adc-share-native" onClick={handleNativeShare}>
              <Share2 aria-hidden="true" className="adc-icon" />
              {messages.shareNative}
            </button>
          </Tooltip>
        )}
        {visibleLinks.map((link) => {
          const label = format('shareOn', { network: messages[NETWORK_LABEL[link.network]] })
          return (
            <Tooltip key={link.network} text={label}>
              <a
                className={`adc-button adc-button--icon adc-share-link adc-share-link--${link.network}`}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={label}
                onClick={() => onShare?.(link.network)}
              >
                <svg aria-hidden="true" className="adc-share-icon" viewBox="0 0 24 24" focusable="false">
                  <path fill="currentColor" d={SHARE_BRAND_ICON_PATHS[link.network]} />
                </svg>
              </a>
            </Tooltip>
          )
        })}
        {canCopy && (
          <Tooltip text={messages.copyLink}>
            <button
              type="button"
              className="adc-button adc-share-copy"
              onClick={() => void handleCopy().catch(() => undefined)}
            >
              {isCopied ? (
                <Check aria-hidden="true" className="adc-icon" />
              ) : (
                <Link2 aria-hidden="true" className="adc-icon" />
              )}
              {messages.copyLink}
            </button>
          </Tooltip>
        )}
      </div>
      <span className="adc-share-status" role="status" aria-live="polite">
        {isCopied ? messages.linkCopied : ''}
      </span>
    </div>
  )
}

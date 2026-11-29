/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { isExternalLinkUrl, type PublicHubLink } from '@adatechnology/link-hub-contracts'
import type { CSSProperties, ReactNode } from 'react'

import { brandIconColors, LinkIconGlyph } from '../icons/LinkIconGlyph'

export type RenderLinkParams = {
  readonly link: PublicHubLink
  readonly href: string
  readonly className: string
  readonly isExternal: boolean
  readonly onClick: () => void
  readonly children: ReactNode
}

export type LinkHubButtonProps = {
  readonly link: PublicHubLink
  readonly opensInNewTabLabel: string
  readonly onClick?: (link: PublicHubLink) => void
  /** The host's router link for site paths (navigates without reloading). Default: a plain `<a>`. */
  readonly renderLink?: (params: RenderLinkParams) => ReactNode
}

type ChipStyle = CSSProperties & Record<'--alh-chip-bg' | '--alh-chip-ink', string>

export function LinkHubButton({ link, opensInNewTabLabel, onClick, renderLink }: LinkHubButtonProps) {
  const isExternal = isExternalLinkUrl(link.url)
  const brand = brandIconColors(link.icon)
  const chipStyle: ChipStyle | undefined = brand
    ? { '--alh-chip-bg': brand.background, '--alh-chip-ink': brand.ink }
    : undefined
  const className = `alh-link${link.isHighlighted ? ' alh-link--highlighted' : ''}`
  const handleClick = () => onClick?.(link)

  const children = (
    <>
      <span className={`alh-link-icon${brand ? ' alh-link-icon--brand' : ''}`} style={chipStyle}>
        <LinkIconGlyph icon={link.icon} size={20} />
      </span>
      <span className="alh-link-text">
        <span className="alh-link-title">{link.title}</span>
        {link.subtitle ? <span className="alh-link-subtitle">{link.subtitle}</span> : null}
      </span>
      {isExternal ? <span className="alh-visually-hidden"> ({opensInNewTabLabel})</span> : null}
    </>
  )

  if (renderLink && !isExternal)
    return <>{renderLink({ link, href: link.url, className, isExternal, onClick: handleClick, children })}</>
  return (
    <a
      className={className}
      href={link.url}
      onClick={handleClick}
      {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {children}
    </a>
  )
}

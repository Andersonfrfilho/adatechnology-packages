/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PublicHubLink } from '@adatechnology/link-hub-contracts'
import type { ReactNode } from 'react'

import { linkHubPublicLabelsFor, type LinkHubPublicLabels } from '../locales/publicLabels'
import { LinkHubButton, type RenderLinkParams } from './LinkHubButton'

export type LinkHubPageProps = {
  readonly links: readonly PublicHubLink[]
  /** Logo, name and tagline of the company — the host owns the brand. */
  readonly header?: ReactNode
  readonly footer?: ReactNode
  /** Picks the built-in labels when `labels` is not given. */
  readonly locale?: string
  readonly labels?: LinkHubPublicLabels
  /** Usually `api.recordClick(link.id)`. */
  readonly onLinkClick?: (link: PublicHubLink) => void
  readonly renderLink?: (params: RenderLinkParams) => ReactNode
  readonly className?: string
}

/** Single column of buttons, phone first; the theme comes from the `--alh-*` variables. */
export function LinkHubPage({
  links,
  header,
  footer,
  locale,
  labels,
  onLinkClick,
  renderLink,
  className,
}: LinkHubPageProps) {
  const text = labels ?? linkHubPublicLabelsFor(locale)
  return (
    <div className={`alh-page${className ? ` ${className}` : ''}`}>
      <div className="alh-column">
        {header}
        {links.length === 0 ? (
          <p className="alh-empty">{text.empty}</p>
        ) : (
          <ul className="alh-list" aria-label={text.listLabel}>
            {links.map((link) => (
              <li key={link.id}>
                <LinkHubButton
                  link={link}
                  opensInNewTabLabel={text.opensInNewTab}
                  onClick={onLinkClick}
                  renderLink={renderLink}
                />
              </li>
            ))}
          </ul>
        )}
        {footer}
      </div>
    </div>
  )
}

export type LinkHubHeaderProps = {
  readonly logo?: ReactNode
  readonly name: string
  readonly tagline?: string
  /** Extra controls (theme, language) shown in the top corner. */
  readonly actions?: ReactNode
}

export function LinkHubHeader({ logo, name, tagline, actions }: LinkHubHeaderProps) {
  return (
    <header className="alh-header">
      {actions ? <div className="alh-header-actions">{actions}</div> : null}
      {logo ? <div className="alh-header-logo">{logo}</div> : null}
      <h1 className="alh-header-name">{name}</h1>
      {tagline ? <p className="alh-header-tagline">{tagline}</p> : null}
    </header>
  )
}

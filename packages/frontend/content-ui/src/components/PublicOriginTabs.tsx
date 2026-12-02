/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Fragment } from 'react'

import type { PublicOriginTab } from '../lib/listUrlState'
import { useContentText, useRenderLink } from '../providers/ContentProvider'

export type PublicOriginTabsProps = {
  readonly active: PublicOriginTab
  /** Link da primeira página da aba; o host decide como a URL leva `?origem=`. */
  readonly getTabHref: (origin: PublicOriginTab) => string
}

const ORIGINS: readonly PublicOriginTab[] = ['casa', 'hospedes']

/** Navegação entre duas listas, cada uma uma URL compartilhável: `<nav>` com links, o atual marcado por `aria-current`. */
export function PublicOriginTabs({ active, getTabHref }: PublicOriginTabsProps) {
  const { messages } = useContentText()
  const renderLink = useRenderLink()
  const labels: Record<PublicOriginTab, string> = {
    casa: messages.tabOriginStaff,
    hospedes: messages.tabOriginCommunity,
  }

  return (
    <nav className="adc-origin-tabs" aria-label={messages.tabsOriginLabel}>
      {ORIGINS.map((origin) => (
        <Fragment key={origin}>
          {renderLink({
            href: getTabHref(origin),
            className: `adc-origin-tab${origin === active ? ' adc-origin-tab--active' : ''}`,
            ...(origin === active ? { 'aria-current': 'page' as const } : {}),
            children: labels[origin],
          })}
        </Fragment>
      ))}
    </nav>
  )
}

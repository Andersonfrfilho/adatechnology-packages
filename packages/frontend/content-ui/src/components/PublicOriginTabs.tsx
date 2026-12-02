/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Fragment, useRef, type KeyboardEvent } from 'react'

import type { PublicOriginTab } from '../lib/listUrlState'
import { useContentText, useRenderLink } from '../providers/ContentProvider'

export type PublicOriginTabsProps = {
  readonly active: PublicOriginTab
  /** Link da primeira página da aba; o host decide como a URL leva `?origem=`. */
  readonly getTabHref: (origin: PublicOriginTab) => string
}

const ORIGINS: readonly PublicOriginTab[] = ['casa', 'hospedes']

/** Abas como links (cada uma é uma URL compartilhável); setas movem o foco, Enter abre. */
export function PublicOriginTabs({ active, getTabHref }: PublicOriginTabsProps) {
  const { messages } = useContentText()
  const renderLink = useRenderLink()
  const listRef = useRef<HTMLDivElement>(null)
  const labels: Record<PublicOriginTab, string> = {
    casa: messages.tabOriginStaff,
    hospedes: messages.tabOriginCommunity,
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const tabs = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])
    const current = tabs.indexOf(document.activeElement as HTMLElement)
    const step = event.key === 'ArrowLeft' ? -1 : 1
    const target =
      event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + step + tabs.length) % tabs.length
    tabs[target]?.focus()
  }

  return (
    <div
      ref={listRef}
      className="adc-origin-tabs"
      role="tablist"
      aria-label={messages.tabsOriginLabel}
      onKeyDown={handleKeyDown}
    >
      {ORIGINS.map((origin) => (
        <Fragment key={origin}>
          {renderLink({
            href: getTabHref(origin),
            className: `adc-origin-tab${origin === active ? ' adc-origin-tab--active' : ''}`,
            ...(origin === active ? { 'aria-current': 'page' as const } : {}),
            children: labels[origin],
            role: 'tab',
            'aria-selected': origin === active,
          })}
        </Fragment>
      ))}
    </div>
  )
}

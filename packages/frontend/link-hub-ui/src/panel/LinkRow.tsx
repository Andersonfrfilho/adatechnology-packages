/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { HubLink } from '@adatechnology/link-hub-contracts'
import { ChevronDown, ChevronUp, GripVertical, MousePointerClick, Pencil, Trash2 } from 'lucide-react'
import type { DragEvent } from 'react'

import { brandIconColors, LinkIconGlyph } from '../icons/LinkIconGlyph'
import type { LinkHubPanelLabels } from '../locales/panelLabels'
import { Switch } from './Switch'

export type LinkRowProps = {
  readonly link: HubLink
  readonly index: number
  readonly total: number
  readonly labels: LinkHubPanelLabels
  readonly isDragTarget: boolean
  readonly onMove: (from: number, to: number) => void
  readonly onEdit: () => void
  readonly onRemove: () => void
  readonly onToggle: (isEnabled: boolean) => void
  readonly onDragStart: (index: number) => void
  readonly onDragEnter: (index: number) => void
  readonly onDrop: () => void
}

export function LinkRow(props: LinkRowProps) {
  const { link, index, total, labels } = props
  const brand = brandIconColors(link.icon)

  function handleDragStart(event: DragEvent<HTMLLIElement>) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', link.id)
    props.onDragStart(index)
  }

  return (
    <li
      className={`alh-row${link.isEnabled ? '' : ' alh-row--off'}${props.isDragTarget ? ' alh-row--target' : ''}`}
      draggable
      onDragStart={handleDragStart}
      onDragEnter={() => props.onDragEnter(index)}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        props.onDrop()
      }}
    >
      <span className="alh-row-grip" title={labels.dragHandle} aria-hidden="true">
        <GripVertical size={18} />
      </span>
      <span className="alh-row-icon" style={brand ? { background: brand.background, color: brand.ink } : undefined}>
        <LinkIconGlyph icon={link.icon} size={18} />
      </span>
      <span className="alh-row-main">
        <span className="alh-row-title">
          {link.title}
          {link.isHighlighted ? <span className="alh-pill alh-pill--accent">{labels.highlighted}</span> : null}
        </span>
        <span className="alh-row-url" title={link.url}>
          {link.url}
        </span>
        <span className="alh-row-clicks" title={labels.clicksRecent(link.clicks.last30Days)}>
          <MousePointerClick size={14} aria-hidden="true" />
          {labels.clicksTotal(link.clicks.total)} · {labels.clicksRecent(link.clicks.last30Days)}
        </span>
      </span>
      <span className="alh-row-actions">
        <Switch
          isOn={link.isEnabled}
          label={`${link.title}: ${link.isEnabled ? labels.enabled : labels.disabled}`}
          stateText={link.isEnabled ? labels.enabled : labels.disabled}
          onChange={props.onToggle}
        />
        <span className="alh-row-buttons">
          <button
            type="button"
            className="alh-icon-button"
            title={labels.moveUp}
            aria-label={`${labels.moveUp}: ${link.title}`}
            disabled={index === 0}
            onClick={() => props.onMove(index, index - 1)}
          >
            <ChevronUp size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="alh-icon-button"
            title={labels.moveDown}
            aria-label={`${labels.moveDown}: ${link.title}`}
            disabled={index === total - 1}
            onClick={() => props.onMove(index, index + 1)}
          >
            <ChevronDown size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="alh-icon-button"
            title={labels.edit}
            aria-label={`${labels.edit}: ${link.title}`}
            onClick={props.onEdit}
          >
            <Pencil size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="alh-icon-button alh-icon-button--danger"
            title={labels.remove}
            aria-label={`${labels.remove}: ${link.title}`}
            onClick={props.onRemove}
          >
            <Trash2 size={18} aria-hidden="true" />
          </button>
        </span>
      </span>
    </li>
  )
}

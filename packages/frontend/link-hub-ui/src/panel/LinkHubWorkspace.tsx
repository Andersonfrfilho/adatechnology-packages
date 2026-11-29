/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { localizeLink, type HubLink } from '@adatechnology/link-hub-contracts'
import { Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import type { LinkHubAdminApi } from '../api/linkHubApi.types'
import { draftFromLink, EMPTY_LINK_DRAFT } from '../lib/linkDraft'
import { linkHubPanelLabelsPtBr, type LinkHubPanelLabels } from '../locales/panelLabels'
import { LinkHubPage } from '../public/LinkHubPage'
import { LinkEditorDialog, type LinkHubLocaleOption } from './LinkEditorDialog'
import { LinkRow } from './LinkRow'
import { ModalFrame } from './ModalFrame'
import { useLinkHubAdmin } from './useLinkHubAdmin'

export type LinkHubWorkspaceProps = {
  readonly api: LinkHubAdminApi
  /** Languages offered in "Translations" (the base text is the default language). */
  readonly locales?: readonly LinkHubLocaleOption[]
  readonly labels?: LinkHubPanelLabels
  /** Header of the phone preview (the host's logo and name); without it the preview is hidden. */
  readonly previewHeader?: ReactNode
  /** Link to the published page, shown next to the title. */
  readonly publicPageLink?: ReactNode
  /** `false` when the host page already shows the title and description (only the actions stay). */
  readonly showHeading?: boolean
}

type Editing = { readonly link?: HubLink }

export function LinkHubWorkspace({
  api,
  locales = [],
  labels = linkHubPanelLabelsPtBr,
  previewHeader,
  publicPageLink,
  showHeading = true,
}: LinkHubWorkspaceProps) {
  const admin = useLinkHubAdmin({ api, labels })
  const [editing, setEditing] = useState<Editing>()
  const [removing, setRemoving] = useState<HubLink>()
  const [dragFrom, setDragFrom] = useState<number>()
  const [dragOver, setDragOver] = useState<number>()

  function handleDrop() {
    if (dragFrom !== undefined && dragOver !== undefined) void admin.move(dragFrom, dragOver)
    setDragFrom(undefined)
    setDragOver(undefined)
  }

  async function handleConfirmRemove() {
    if (!removing) return
    if (await admin.remove(removing.id)) setRemoving(undefined)
  }

  const previewLinks = admin.links.filter((link) => link.isEnabled).map((link) => localizeLink({ link }))

  return (
    <section className="alh-workspace">
      <header className="alh-workspace-header">
        <div>
          {showHeading ? (
            <>
              <h1 className="alh-workspace-title">{labels.title}</h1>
              <p className="alh-workspace-description">{labels.description}</p>
            </>
          ) : null}
          {publicPageLink}
        </div>
        <button type="button" className="alh-button alh-button--primary" onClick={() => setEditing({})}>
          <Plus size={18} aria-hidden="true" />
          {labels.add}
        </button>
      </header>

      <div className="alh-notice-slot" aria-live="polite">
        {admin.notice ? (
          <p
            className={`alh-notice alh-notice--${admin.notice.kind}`}
            role={admin.notice.kind === 'error' ? 'alert' : 'status'}
          >
            {admin.notice.text}
            <button type="button" className="alh-notice-close" aria-label={labels.close} onClick={admin.dismissNotice}>
              ×
            </button>
          </p>
        ) : null}
      </div>

      <div className={`alh-workspace-body${previewHeader ? ' alh-workspace-body--preview' : ''}`}>
        <div>
          {admin.loadState === 'loading' ? <p className="alh-state">{labels.loading}</p> : null}
          {admin.loadState === 'error' ? (
            <p className="alh-state">
              {labels.loadError}{' '}
              <button type="button" className="alh-button alh-button--ghost" onClick={() => void admin.reload()}>
                {labels.retry}
              </button>
            </p>
          ) : null}
          {admin.loadState === 'ready' && admin.links.length === 0 ? <p className="alh-state">{labels.empty}</p> : null}
          {admin.loadState === 'ready' && admin.links.length > 0 ? (
            <ol className="alh-rows" onDragEnd={() => setDragFrom(undefined)}>
              {admin.links.map((link, index) => (
                <LinkRow
                  key={link.id}
                  link={link}
                  index={index}
                  total={admin.links.length}
                  labels={labels}
                  isDragTarget={dragFrom !== undefined && dragOver === index && dragFrom !== index}
                  onMove={(from, to) => void admin.move(from, to)}
                  onEdit={() => setEditing({ link })}
                  onRemove={() => setRemoving(link)}
                  onToggle={(isEnabled) => void admin.setEnabled(link.id, isEnabled)}
                  onDragStart={setDragFrom}
                  onDragEnter={setDragOver}
                  onDrop={handleDrop}
                />
              ))}
            </ol>
          ) : null}
        </div>
        {previewHeader ? (
          <aside className="alh-preview" aria-label={labels.previewTitle}>
            <p className="alh-preview-title">{labels.previewTitle}</p>
            <div className="alh-preview-phone">
              <LinkHubPage links={previewLinks} header={previewHeader} />
            </div>
          </aside>
        ) : null}
      </div>

      {editing ? (
        <LinkEditorDialog
          initialDraft={editing.link ? draftFromLink(editing.link) : EMPTY_LINK_DRAFT}
          isNew={!editing.link}
          locales={locales}
          labels={labels}
          onSave={(draft) => admin.save(draft, editing.link?.id)}
          onClose={() => setEditing(undefined)}
        />
      ) : null}

      {removing ? (
        <ModalFrame
          title={labels.confirmRemoveTitle}
          size="small"
          onClose={() => setRemoving(undefined)}
          footer={
            <>
              <button type="button" className="alh-button alh-button--ghost" onClick={() => setRemoving(undefined)}>
                {labels.cancel}
              </button>
              <button
                type="button"
                className="alh-button alh-button--danger"
                onClick={() => void handleConfirmRemove()}
              >
                {labels.remove}
              </button>
            </>
          }
        >
          <p>{labels.confirmRemoveText(removing.title)}</p>
        </ModalFrame>
      ) : null}
    </section>
  )
}

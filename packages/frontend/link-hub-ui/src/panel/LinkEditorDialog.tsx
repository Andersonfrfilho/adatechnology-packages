/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { LINK_LIMITS, type LinkTranslation } from '@adatechnology/link-hub-contracts'
import { useState } from 'react'

import { hasDraftErrors, validateLinkDraft, type LinkDraft, type LinkDraftErrors } from '../lib/linkDraft'
import type { LinkHubPanelLabels } from '../locales/panelLabels'
import { IconPicker } from './IconPicker'
import { ModalFrame } from './ModalFrame'
import { Switch } from './Switch'
import { TextField } from './TextField'

export type LinkHubLocaleOption = { readonly code: string; readonly label: string }

export type LinkEditorDialogProps = {
  readonly initialDraft: LinkDraft
  readonly isNew: boolean
  readonly locales: readonly LinkHubLocaleOption[]
  readonly labels: LinkHubPanelLabels
  readonly onSave: (draft: LinkDraft) => Promise<boolean>
  readonly onClose: () => void
}

function errorText(params: {
  readonly error: LinkDraftErrors['url']
  readonly labels: LinkHubPanelLabels
}): string | undefined {
  if (params.error === 'required') return params.labels.required
  if (params.error === 'invalid') return params.labels.invalidUrl
  return undefined
}

export function LinkEditorDialog({ initialDraft, isNew, locales, labels, onSave, onClose }: LinkEditorDialogProps) {
  const [draft, setDraft] = useState(initialDraft)
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const errors = isSubmitted ? validateLinkDraft(draft) : {}

  const update = (patch: Partial<LinkDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const updateTranslation = (params: { readonly code: string; readonly patch: LinkTranslation }) =>
    setDraft((current) => ({
      ...current,
      translations: {
        ...current.translations,
        [params.code]: { ...current.translations[params.code], ...params.patch },
      },
    }))

  async function handleSave() {
    setIsSubmitted(true)
    if (hasDraftErrors(validateLinkDraft(draft))) return
    setIsSaving(true)
    const isSaved = await onSave(draft)
    setIsSaving(false)
    if (isSaved) onClose()
  }

  const footer = (
    <>
      <button type="button" className="alh-button alh-button--ghost" onClick={onClose} disabled={isSaving}>
        {labels.cancel}
      </button>
      <button type="button" className="alh-button alh-button--primary" onClick={handleSave} disabled={isSaving}>
        {isSaving ? labels.saving : labels.save}
      </button>
    </>
  )

  return (
    <ModalFrame title={isNew ? labels.editorCreateTitle : labels.editorEditTitle} onClose={onClose} footer={footer}>
      <div className="alh-editor-grid">
        <TextField
          label={labels.fieldTitle}
          value={draft.title}
          maxLength={LINK_LIMITS.TITLE}
          error={errors.title ? labels.required : undefined}
          onChange={(title) => update({ title })}
        />
        <TextField
          label={labels.fieldSubtitle}
          hint={labels.fieldSubtitleHint}
          value={draft.subtitle}
          maxLength={LINK_LIMITS.SUBTITLE}
          onChange={(subtitle) => update({ subtitle })}
        />
        <TextField
          label={labels.fieldUrl}
          hint={labels.fieldUrlHint}
          value={draft.url}
          inputMode="url"
          maxLength={LINK_LIMITS.URL}
          placeholder="https://"
          error={errorText({ error: errors.url, labels })}
          onChange={(url) => update({ url })}
        />
        <div className="alh-field alh-editor-switches">
          <Switch
            isOn={draft.isEnabled}
            label={labels.fieldEnabled}
            stateText={labels.fieldEnabled}
            onChange={(isEnabled) => update({ isEnabled })}
          />
          <Switch
            isOn={draft.isHighlighted}
            label={labels.fieldHighlight}
            stateText={labels.fieldHighlight}
            onChange={(isHighlighted) => update({ isHighlighted })}
          />
          <p className="alh-field-hint">{labels.fieldHighlightHint}</p>
        </div>
      </div>
      <div className="alh-field">
        <span className="alh-field-label">{labels.fieldIcon}</span>
        <IconPicker
          value={draft.icon}
          labels={labels.icons}
          groupLabel={labels.fieldIcon}
          onChange={(icon) => update({ icon })}
        />
      </div>
      {locales.length > 0 ? (
        <details className="alh-translations">
          <summary>{labels.translationsTitle}</summary>
          <p className="alh-field-hint">{labels.translationsHint}</p>
          {locales.map((locale) => (
            <fieldset key={locale.code} className="alh-translation">
              <legend>{locale.label}</legend>
              <TextField
                label={labels.fieldTitle}
                lang={locale.code}
                placeholder={draft.title}
                maxLength={LINK_LIMITS.TITLE}
                value={draft.translations[locale.code]?.title ?? ''}
                onChange={(title) => updateTranslation({ code: locale.code, patch: { title } })}
              />
              <TextField
                label={labels.fieldSubtitle}
                lang={locale.code}
                placeholder={draft.subtitle}
                maxLength={LINK_LIMITS.SUBTITLE}
                value={draft.translations[locale.code]?.subtitle ?? ''}
                onChange={(subtitle) => updateTranslation({ code: locale.code, patch: { subtitle } })}
              />
            </fieldset>
          ))}
        </details>
      ) : null}
    </ModalFrame>
  )
}

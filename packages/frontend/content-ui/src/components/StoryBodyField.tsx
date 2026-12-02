/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useId } from 'react'

import type { StoryEditorState } from '../hooks/useCommunityStoryEditor'
import { useContentText } from '../providers/ContentProvider'
import { MarkdownEditor } from './MarkdownEditor'

export type StoryBodyFieldProps = {
  readonly editor: StoryEditorState
}

/** Corpo em Markdown com a barra e o diálogo de fotos (teto vindo do `getLimits` do host). */
export function StoryBodyField({ editor }: StoryBodyFieldProps) {
  const { messages, format } = useContentText()
  const id = useId()
  return (
    <div className="adc-field">
      <span className="adc-label" id={`${id}-label`}>
        {messages.storiesFieldBody}
      </span>
      <MarkdownEditor
        value={editor.draft.body}
        onChange={(value) => editor.update('body', value)}
        labelledBy={`${id}-label`}
        describedBy={`${id}-hint`}
        onUploadImage={editor.uploadImage}
        {...(editor.maxImages === undefined ? {} : { maxImages: editor.maxImages })}
      />
      <small id={`${id}-hint`} className="adc-hint">
        {messages.storiesPhotosPublicNotice}
        {editor.maxImages !== undefined && ` ${format('storiesPhotoLimit', { max: editor.maxImages })}`}
      </small>
      {editor.errors.body && <small className="adc-error">{messages.storiesBodyRequired}</small>}
    </div>
  )
}

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useContentText } from '../providers/ContentProvider'
import { CheckBox } from './CheckBox'

export type CommunityTermsConfirmationProps = {
  readonly isAccepted: boolean
  readonly onChange: (isAccepted: boolean) => void
}

/** Aceite dos termos (spec 3.2): sem ele o "Enviar" fica desabilitado e a API também recusa (422). */
export function CommunityTermsConfirmation({ isAccepted, onChange }: CommunityTermsConfirmationProps) {
  const { messages } = useContentText()
  return (
    <fieldset className="adc-section adc-terms">
      <legend>{messages.storiesTermsIntro}</legend>
      <ul className="adc-terms__list">
        <li>{messages.storiesTerms1}</li>
        <li>{messages.storiesTerms2}</li>
        <li>{messages.storiesTerms3}</li>
        <li>{messages.storiesTerms4}</li>
      </ul>
      <div className="adc-terms__accept">
        <CheckBox checked={isAccepted} label={messages.storiesTermsAccept} onChange={() => onChange(!isAccepted)} />
        <button
          type="button"
          className="adc-terms__text"
          aria-hidden="true"
          tabIndex={-1}
          onClick={() => onChange(!isAccepted)}
        >
          {messages.storiesTermsAccept}
        </button>
      </div>
    </fieldset>
  )
}

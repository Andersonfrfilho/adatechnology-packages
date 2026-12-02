/**
 * Copyright (c) 2026 Ada Technology.
 * Licensed under the MIT License.
 */

import { FiscalError } from './FiscalError'

export const CORRECTION_LETTER_XML_ERROR_CODE = 'CORRECTION_LETTER_XML_INVALID'

/** A mensagem cita só o nome do elemento: conteúdo de XML fiscal nunca entra no erro. */
export class CorrectionLetterXmlError extends FiscalError {
  override readonly name = 'CorrectionLetterXmlError'

  constructor(detail: string) {
    const message = `Correction letter XML cannot be read: ${detail}`
    super(message, CORRECTION_LETTER_XML_ERROR_CODE, message, null)
  }
}

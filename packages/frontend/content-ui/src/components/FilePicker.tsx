/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Seletor de arquivo estilizado: botão + nome do arquivo, com os textos vindos das mensagens (o
 * `<input type="file">` nativo mostra o idioma do navegador e não aceita estilo).
 */

import { ImageUp } from 'lucide-react'
import { useRef, useState } from 'react'

export type FilePickerProps = {
  readonly labels: { readonly button: string; readonly empty: string }
  readonly accept: string
  readonly isBusy?: boolean
  /** Com vários, o `onPick` recebe todos de uma vez e o campo mantém o texto vazio (dica). */
  readonly isMultiple?: boolean
  readonly onPick: (files: readonly File[]) => void
}

export function FilePicker({ labels, accept, isBusy = false, isMultiple = false, onPick }: FilePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')

  return (
    <div className="adc-file-picker">
      <button type="button" className="adc-button" disabled={isBusy} onClick={() => inputRef.current?.click()}>
        <ImageUp aria-hidden="true" className="adc-icon" />
        {labels.button}
      </button>
      <span className="adc-file-name" aria-live="polite">
        {fileName || labels.empty}
      </span>
      <input
        ref={inputRef}
        hidden
        type="file"
        accept={accept}
        multiple={isMultiple}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          const [file] = files
          if (!file) return
          if (!isMultiple) setFileName(file.name)
          onPick(files)
        }}
      />
    </div>
  )
}

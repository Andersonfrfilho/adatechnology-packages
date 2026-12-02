/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Seletor de arquivo estilizado: botão + nome do arquivo, com os textos vindos das mensagens (o
 * `<input type="file">` nativo mostra o idioma do navegador e não aceita estilo).
 */

import { ImageUp } from 'lucide-react'
import { useRef, useState } from 'react'

type FilePickerBaseProps = {
  readonly buttonLabel: string
  readonly emptyLabel: string
  readonly accept: string
  readonly isBusy?: boolean
}

/** `onPickMany` liga a escolha de vários arquivos e entrega todos de uma vez. */
export type FilePickerProps = FilePickerBaseProps &
  (
    | { readonly onPick: (file: File) => void; readonly onPickMany?: undefined }
    | { readonly onPickMany: (files: readonly File[]) => void; readonly onPick?: undefined }
  )

export function FilePicker({ buttonLabel, emptyLabel, accept, isBusy = false, onPick, onPickMany }: FilePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')

  return (
    <div className="adc-file-picker">
      <button type="button" className="adc-button" disabled={isBusy} onClick={() => inputRef.current?.click()}>
        <ImageUp aria-hidden="true" className="adc-icon" />
        {buttonLabel}
      </button>
      <span className="adc-file-name" aria-live="polite">
        {fileName || emptyLabel}
      </span>
      <input
        ref={inputRef}
        hidden
        type="file"
        accept={accept}
        multiple={Boolean(onPickMany)}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? [])
          event.target.value = ''
          const [file] = files
          if (!file) return
          if (onPickMany) return onPickMany(files)
          setFileName(file.name)
          onPick?.(file)
        }}
      />
    </div>
  )
}

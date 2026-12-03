/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Caixa de seleção da casa: o input de verdade (teclado e leitor de tela nativos) cobre a área de
 * toque sem aparência própria; a caixa visível é desenhada por baixo com as cores do tema.
 */

import { Check } from 'lucide-react'

export type CheckboxProps = {
  /** Texto lido pelo leitor de tela ("Selecionar Pedido 1001"). */
  readonly label: string
  readonly isChecked: boolean
  readonly onChange: () => void
}

export function Checkbox({ label, isChecked, onChange }: CheckboxProps) {
  return (
    <span className="apy-checkbox">
      <input
        type="checkbox"
        className="apy-checkbox-input"
        aria-label={label}
        checked={isChecked}
        onChange={onChange}
      />
      <span className="apy-checkbox-box" aria-hidden="true">
        <Check className="apy-icon" />
      </span>
    </span>
  )
}

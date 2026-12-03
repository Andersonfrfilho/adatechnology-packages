/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Caixa de seleção da casa: o input de verdade (teclado e leitor de tela nativos) cobre a área de
 * toque sem aparência própria; a caixa visível é desenhada por baixo com as cores do tema.
 */

import { Check, Minus } from 'lucide-react'
import { useEffect, useRef } from 'react'

export type CheckboxProps = {
  /** Texto lido pelo leitor de tela ("Selecionar Pedido 1001"). */
  readonly label: string
  readonly isChecked: boolean
  /** Seleção parcial (o "selecionar todos" com só alguns marcados): o leitor anuncia "parcialmente marcado". */
  readonly isIndeterminate?: boolean
  readonly isDisabled?: boolean
  readonly id?: string
  readonly name?: string
  /** Sem argumento, de propósito: o valor novo é decidido por quem controla `isChecked`, não pelo evento. */
  readonly onChange: () => void
}

export function Checkbox({
  label,
  isChecked,
  isIndeterminate = false,
  isDisabled = false,
  id,
  name,
  onChange,
}: CheckboxProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  // `indeterminate` não é atributo HTML: só existe como propriedade do elemento.
  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = isIndeterminate
  }, [isIndeterminate])

  const Glyph = isIndeterminate ? Minus : Check
  return (
    <span className="apy-checkbox">
      <input
        ref={inputRef}
        type="checkbox"
        className="apy-checkbox-input"
        aria-label={label}
        checked={isChecked}
        disabled={isDisabled}
        {...(id ? { id } : {})}
        {...(name ? { name } : {})}
        onChange={onChange}
      />
      <span className="apy-checkbox-box" aria-hidden="true">
        <Glyph className="apy-icon" />
      </span>
    </span>
  )
}

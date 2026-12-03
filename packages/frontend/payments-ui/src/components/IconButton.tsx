/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Botão só de ícone: o nome acessível e o tooltip são o mesmo texto. Desabilitado com motivo usa
 * `aria-disabled` (continua no foco, e o tooltip explica por que não dá).
 */

import type { LucideIcon } from 'lucide-react'

import { Tooltip } from './Tooltip'

export type IconButtonProps = {
  readonly label: string
  readonly icon: LucideIcon
  readonly onClick: () => void
  readonly isDisabled?: boolean
  readonly isDanger?: boolean
}

export function IconButton({ label, icon: Icon, onClick, isDisabled = false, isDanger = false }: IconButtonProps) {
  return (
    <Tooltip text={label}>
      <button
        type="button"
        className={`apy-icon-button${isDanger ? ' apy-icon-button--danger' : ''}`}
        aria-label={label}
        aria-disabled={isDisabled || undefined}
        onClick={() => {
          if (!isDisabled) onClick()
        }}
      >
        <Icon aria-hidden="true" className="apy-icon" />
      </button>
    </Tooltip>
  )
}

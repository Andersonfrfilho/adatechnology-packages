/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ReactNode } from 'react'

import type { AsyncResource } from '../hooks/useAsyncResource'
import { useContentText } from '../providers/ContentProvider'

export type AsyncGateProps = {
  readonly resource: Pick<AsyncResource<unknown>, 'data' | 'error' | 'isLoading' | 'reload'>
  readonly children: ReactNode
}

/** Erro com "Tentar de novo", carregando, ou o conteúdo quando já há dados. */
export function AsyncGate({ resource, children }: AsyncGateProps): ReactNode {
  const { messages } = useContentText()
  if (resource.error !== undefined && !resource.isLoading) {
    return (
      <div className="adc-state adc-state--error" role="alert">
        {messages.loadError}
        <button type="button" className="adc-button" onClick={resource.reload}>
          {messages.retry}
        </button>
      </div>
    )
  }
  if (resource.isLoading && !resource.data) {
    return (
      <p className="adc-state" role="status">
        {messages.loading}
      </p>
    )
  }
  return children
}

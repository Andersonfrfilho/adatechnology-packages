/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Flag } from 'lucide-react'
import { useState } from 'react'

import { useContentPublicApi, useContentText } from '../providers/ContentProvider'
import { ReportPostDialog } from './ReportPostDialog'
import { Tooltip } from './Tooltip'

export type ReportPostControlProps = {
  readonly postId: string
}

/** Botão "Denunciar" + janela + confirmação; some quando o host não implementa `reportPost`. */
export function ReportPostControl({ postId }: ReportPostControlProps) {
  const api = useContentPublicApi()
  const { messages } = useContentText()
  const [isOpen, setIsOpen] = useState(false)
  const [isSent, setIsSent] = useState(false)
  const reportPost = api.reportPost?.bind(api)
  if (!reportPost) return null

  function handleSent(): void {
    setIsOpen(false)
    setIsSent(true)
  }

  return (
    <div className="adc-report">
      {isSent ? (
        <p className="adc-state" role="status">
          {messages.reportSent}
        </p>
      ) : (
        <Tooltip text={messages.reportButton}>
          <button type="button" className="adc-button adc-button--ghost" onClick={() => setIsOpen(true)}>
            <Flag aria-hidden="true" className="adc-icon" />
            {messages.reportButton}
          </button>
        </Tooltip>
      )}
      {isOpen && (
        <ReportPostDialog postId={postId} onReport={reportPost} onSent={handleSent} onClose={() => setIsOpen(false)} />
      )}
    </div>
  )
}

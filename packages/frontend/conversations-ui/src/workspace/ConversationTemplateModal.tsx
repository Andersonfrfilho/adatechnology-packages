/**
 * Escolha do modelo para voltar a falar com um cliente cuja janela de 24 h fechou.
 *
 * O host lista os modelos já aprovados **para esta conversa** (`listTemplates(conversationId)`), com o texto como o
 * cliente vai ler (`bodyText` já preenchido): quem conhece o cliente e a reserva é o host. A tela só mostra, deixa
 * escolher e pede o envio; nada sai sem o clique.
 */

import { useEffect, useMemo, useState } from 'react'

import { useConversations } from '../providers/ConversationsProvider'
import type { ConversationTemplate } from '../providers/types'

export interface ConversationTemplateModalLabels {
  readonly title: string
  readonly hint: string
  readonly search: string
  readonly empty: string
  readonly cancel: string
  readonly send: string
  readonly sending: string
  readonly marketing: string
}

export const DEFAULT_CONVERSATION_TEMPLATE_MODAL_LABELS: ConversationTemplateModalLabels = {
  title: 'Voltar a falar com o cliente',
  hint: 'A janela de 24 h fechou: só um modelo aprovado pela Meta chega ao cliente. Cada envio é cobrado pela Meta.',
  search: 'Buscar modelo',
  empty: 'Nenhum modelo aprovado serve para esta conversa.',
  cancel: 'Cancelar',
  send: 'Enviar modelo',
  sending: 'Enviando…',
  marketing: 'marketing',
}

export interface ConversationTemplateModalProps {
  readonly conversationId: string
  readonly sending: boolean
  readonly labels?: Partial<ConversationTemplateModalLabels>
  readonly onClose: () => void
  readonly onSend: (templateName: string) => void
}

export function ConversationTemplateModal({ conversationId, sending, labels: labelsOverride, onClose, onSend }: ConversationTemplateModalProps) {
  const context = useConversations()
  if (!context) throw new Error('ConversationTemplateModal requires an ancestor <ConversationsProvider>')
  const { api } = context
  const labels = { ...DEFAULT_CONVERSATION_TEMPLATE_MODAL_LABELS, ...labelsOverride }

  const [templates, setTemplates] = useState<readonly ConversationTemplate[]>([])
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState('')

  useEffect(() => {
    let active = true
    void api
      .listTemplates?.(conversationId)
      .then((loaded) => {
        if (!active) return
        setTemplates(loaded)
        // Um modelo só: já vem escolhido, falta conferir o texto e enviar.
        if (loaded.length === 1 && loaded[0]) setSelected(loaded[0].name)
      })
      .catch(() => {
        // Lista vazia já comunica o que houve.
      })
    return () => {
      active = false
    }
  }, [api, conversationId])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    if (!term) return templates
    return templates.filter((template) => `${template.name} ${template.bodyText ?? ''}`.toLowerCase().includes(term))
  }, [templates, search])

  return (
    <div className="cv-workspace-modal" role="dialog" aria-modal="true" aria-label={labels.title}>
      <div className="cv-workspace-modal__box">
        <header className="cv-workspace-modal__header">
          <div>
            <h3>{labels.title}</h3>
            <p>{labels.hint}</p>
          </div>
          <button data-cv-tooltip={labels.cancel} type="button" onClick={onClose} aria-label={labels.cancel}>
            ✕
          </button>
        </header>

        {templates.length > 4 ? (
          <div className="cv-workspace-modal__search">
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={labels.search} aria-label={labels.search} />
          </div>
        ) : null}

        <div className="cv-workspace-modal__list">
          {filtered.length === 0 ? <p className="cv-workspace-empty">{labels.empty}</p> : null}
          {filtered.map((template) => (
            <button
              key={template.name}
              type="button"
              onClick={() => setSelected(template.name)}
              aria-pressed={template.name === selected}
              className={`cv-workspace-modal__item cv-template-option${template.name === selected ? ' cv-workspace-modal__item--on' : ''}`}
            >
              <span className="cv-workspace-modal__item-name">
                {template.name}
                {template.category?.toLowerCase() === 'marketing' ? <span className="cv-template-option__tag">{labels.marketing}</span> : null}
              </span>
              {template.bodyText ? <span className="cv-template-option__body">{template.bodyText}</span> : null}
            </button>
          ))}
        </div>

        <footer className="cv-workspace-modal__footer">
          <button type="button" onClick={onClose}>
            {labels.cancel}
          </button>
          <button type="button" disabled={sending || selected === ''} onClick={() => onSend(selected)}>
            {sending ? labels.sending : labels.send}
          </button>
        </footer>
      </div>
    </div>
  )
}

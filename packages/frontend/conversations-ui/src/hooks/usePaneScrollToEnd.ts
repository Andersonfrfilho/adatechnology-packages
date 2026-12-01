import { useEffect, type RefObject } from 'react'

// O resumo e as mensagens chegam depois de o painel abrir: o fim é retomado enquanto eles assentam.
const SETTLE_DELAYS_MS = [0, 400, 1200] as const

/**
 * Em tela baixa o painel da conversa rola inteiro (resumo, mensagens prontas e conversa). Abrir uma
 * conversa mostra o fim dele — as últimas mensagens e o campo de resposta —, não o resumo do topo.
 * Só age quando o painel transborda; numa tela alta nada muda.
 */
export function usePaneScrollToEnd(params: {
  readonly paneRef: RefObject<HTMLElement | null>
  readonly conversationId: string
}): void {
  const { paneRef, conversationId } = params
  useEffect(() => {
    const timers = SETTLE_DELAYS_MS.map((delay) =>
      setTimeout(() => {
        const pane = paneRef.current
        if (pane && pane.scrollHeight > pane.clientHeight) pane.scrollTop = pane.scrollHeight
      }, delay),
    )
    return () => timers.forEach(clearTimeout)
  }, [paneRef, conversationId])
}

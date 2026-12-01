import { useEffect, useState } from 'react'

/** Notebook de 768 px de altura com as barras do navegador (e do sistema) fica abaixo disto. */
export const SHORT_SCREEN_MAX_HEIGHT_PX = 820

const QUERY = `(max-height: ${SHORT_SCREEN_MAX_HEIGHT_PX}px)`

/** Tela baixa: o que não é a conversa (resumo, mensagens prontas) cede altura para as mensagens. */
export function useIsShortScreen(): boolean {
  const [isShort, setIsShort] = useState(() => typeof window !== 'undefined' && window.matchMedia(QUERY).matches)

  useEffect(() => {
    const query = window.matchMedia(QUERY)
    const handleChange = (event: MediaQueryListEvent): void => setIsShort(event.matches)
    query.addEventListener('change', handleChange)
    setIsShort(query.matches)
    return () => query.removeEventListener('change', handleChange)
  }, [])

  return isShort
}

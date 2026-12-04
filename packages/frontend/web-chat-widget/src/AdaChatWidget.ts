/**
 * Copyright (c) 2026 Ada Technology. All rights reserved.
 *
 * This source code is proprietary and confidential. Unauthorized copying,
 * modification, distribution, or use of this file, via any medium, is
 * strictly prohibited without prior written permission from Ada Technology.
 */

import { WidgetApi } from './widget.api'
import {
  API_BASE_ATTRIBUTE,
  DEFAULT_INPUT_HINT,
  HANDOFF_OUTCOME,
  MESSAGE_DIRECTION,
  SESSION_STORAGE_KEY,
  WIDGET_ATTRIBUTE,
} from './widget.constant'
import { toAudioFailureMessage } from './widget.failure'
import { resolveAvatarSrc } from './widget.avatar'
import { resolveLocale, type ResolvedLocale } from './widget.locale'
import { WidgetNotifier } from './widget.notify'
import { AudioRecorder, isRecordingSupported } from './widget.recorder'
import { resolveInitialSession } from './widget.session'
import { WidgetView } from './widget.view'
import type { WidgetTranscript } from './types/widget.types'

const EMPTY_TRANSCRIPT: WidgetTranscript = { messages: [], options: [], inputHint: DEFAULT_INPUT_HINT }

/**
 * O elemento so guarda estado e liga API e tela.
 *
 * A sessao nasce no primeiro clique, nao no carregamento da pagina: visitante que nunca abre o chat
 * nao vira conversa no painel nem consome a cota de criacao de sessao.
 */
export class AdaChatWidget extends HTMLElement {
  #api?: WidgetApi
  #view?: WidgetView
  readonly #recorder = new AudioRecorder()
  #notifier = new WidgetNotifier({ title: '', body: '' })
  #locale: ResolvedLocale = resolveLocale(undefined)
  #hasFixedSession = false
  #unsubscribe: (() => void) | undefined
  #sessionId = ''
  #isOpen = false
  #isBusy = false
  #isRecording = false
  #status = ''
  #hasFailed = false
  #unreadCount = 0
  #lastSeenBotMessageId = ''
  #transcript: WidgetTranscript = EMPTY_TRANSCRIPT

  connectedCallback(): void {
    const baseUrl = this.getAttribute(API_BASE_ATTRIBUTE)
    if (!baseUrl) throw new Error(`<ada-chat-widget> requires the ${API_BASE_ATTRIBUTE} attribute`)

    this.#api = new WidgetApi({ baseUrl })
    const title = this.#readText(WIDGET_ATTRIBUTE.HEADER_TITLE)
    this.#locale = resolveLocale(this.getAttribute(WIDGET_ATTRIBUTE.LOCALE))
    this.#notifier = new WidgetNotifier({
      title: title ?? this.#locale.texts.notification.title,
      body: this.#locale.texts.notification.body,
    })

    const session = resolveInitialSession(
      this.getAttribute(WIDGET_ATTRIBUTE.SESSION_ID),
      sessionStorage.getItem(SESSION_STORAGE_KEY),
    )
    this.#sessionId = session.sessionId
    this.#hasFixedSession = session.isFixed

    this.#view = new WidgetView(
      this.attachShadow({ mode: 'open' }),
      {
        onToggle: () => void this.#toggle(),
        onSubmit: (text) => void this.#submit(text),
        // Navegador sem `MediaRecorder` nao recebe o callback, e o microfone nem chega a existir.
        ...(isRecordingSupported() ? { onToggleRecording: () => void this.#toggleRecording() } : {}),
      },
      {
        locale: this.#locale,
        title,
        subtitle: this.#readText(WIDGET_ATTRIBUTE.SUBTITLE),
        launcherLabel: this.#readText(WIDGET_ATTRIBUTE.LAUNCHER_LABEL),
        avatarSrc: resolveAvatarSrc(this.getAttribute(WIDGET_ATTRIBUTE.AVATAR_SRC)),
      },
    )

    document.addEventListener('visibilitychange', this.#handleVisibilityChange)
    this.#render()
  }

  #readText(attribute: string): string | undefined {
    return this.getAttribute(attribute)?.trim() || undefined
  }

  disconnectedCallback(): void {
    document.removeEventListener('visibilitychange', this.#handleVisibilityChange)
    this.#unsubscribe?.()
    this.#unsubscribe = undefined
  }

  /** Voltar para a aba com o painel aberto e ter lido: o badge nao pode sobreviver a isso. */
  readonly #handleVisibilityChange = (): void => {
    if (document.hidden || !this.#isOpen || this.#unreadCount === 0) return

    this.#markAsRead()
    this.#render()
  }

  #render(): void {
    this.#view?.render({
      isOpen: this.#isOpen,
      isBusy: this.#isBusy,
      isRecording: this.#isRecording,
      status: this.#status,
      hasFailed: this.#hasFailed,
      unreadCount: this.#unreadCount,
      transcript: this.#transcript,
    })
  }

  #setStatus(status: string, hasFailed = false): void {
    this.#status = status
    this.#hasFailed = hasFailed
    this.#render()
  }

  async #toggle(): Promise<void> {
    this.#isOpen = !this.#isOpen
    this.#render()

    if (!this.#isOpen) return

    // Clique do usuario: e a unica janela em que o navegador aceita ligar audio e pedir permissao.
    this.#notifier.unlock()
    this.#markAsRead()
    this.#view?.focusInput()
    await this.#start()
  }

  /**
   * Sessao gravada que o servidor ja nao conhece derruba o widget para sempre sem este descarte.
   *
   * A conversa expira no servidor e a aba continua com o id antigo; o `catch` limpa e abre outra,
   * senao o visitante ficaria olhando a mesma mensagem de erro a cada clique.
   */
  async #start(): Promise<void> {
    if (!this.#api || this.#isBusy) return

    this.#isBusy = true
    this.#setStatus(this.#sessionId ? '' : this.#locale.texts.status.starting)

    try {
      if (!this.#sessionId) await this.#openSession()
      await this.#refresh()
      this.#listen()
      this.#setStatus('')
    } catch {
      // Sessao do host nao se descarta: ele a abriu, e criar outra desligaria o usuario da conversa dele.
      if (!this.#hasFixedSession) {
        sessionStorage.removeItem(SESSION_STORAGE_KEY)
        this.#sessionId = ''
      }
      this.#setStatus(this.#locale.texts.status.startFailed, true)
    } finally {
      this.#isBusy = false
      this.#render()
    }
  }

  async #openSession(): Promise<void> {
    if (!this.#api) return

    this.#sessionId = await this.#api.createSession()
    sessionStorage.setItem(SESSION_STORAGE_KEY, this.#sessionId)
  }

  async #refresh(): Promise<void> {
    if (!this.#api || !this.#sessionId) return

    this.#transcript = await this.#api.listMessages(this.#sessionId)
    this.#trackUnread()
    this.#render()
  }

  /**
   * Conta fala nova do bot desde a ultima vez que o visitante realmente olhou.
   *
   * O corte e por id da ultima mensagem vista, e nao por diferenca de tamanho da lista: a mesma
   * conversa e recarregada inteira a cada evento, e comparar contagem marcaria tudo como novo
   * sempre que o `refresh` rodasse por outro motivo.
   *
   * Painel aberto com a aba visivel nao gera aviso — a pessoa esta lendo. Com a aba escondida
   * gera, porque ela pode estar em outra janela esperando a resposta.
   */
  #trackUnread(): void {
    const botMessages = this.#transcript.messages.filter((message) => message.direction === MESSAGE_DIRECTION.OUTBOUND)
    const latest = botMessages.at(-1)
    if (!latest) return

    if (!this.#lastSeenBotMessageId) return this.#markAsRead()
    if (latest.id === this.#lastSeenBotMessageId) return

    if (this.#isOpen && !document.hidden) return this.#markAsRead()

    const seenIndex = botMessages.findIndex((message) => message.id === this.#lastSeenBotMessageId)
    this.#unreadCount = seenIndex === -1 ? botMessages.length : botMessages.length - 1 - seenIndex
    this.#notifier.notify()
  }

  #markAsRead(): void {
    const latest = this.#transcript.messages
      .filter((message) => message.direction === MESSAGE_DIRECTION.OUTBOUND)
      .at(-1)

    this.#lastSeenBotMessageId = latest?.id ?? this.#lastSeenBotMessageId
    this.#unreadCount = 0
  }

  #listen(): void {
    if (!this.#api || this.#unsubscribe) return

    this.#unsubscribe = this.#api.subscribe({
      sessionId: this.#sessionId,
      onChange: () => void this.#refresh(),
    })
  }

  /**
   * O mesmo botao comeca e termina a gravacao.
   *
   * Enquanto grava, o widget nao fica ocupado: o visitante continua podendo digitar e desistir do
   * audio. So o envio bloqueia, porque ai a conversa realmente andou um passo.
   */
  async #toggleRecording(): Promise<void> {
    if (this.#isRecording) return this.#finishRecording()

    try {
      await this.#recorder.start(() => void this.#finishRecording())
      this.#isRecording = true
      this.#setStatus(this.#locale.texts.status.recording)
    } catch {
      this.#setStatus(this.#locale.texts.status.microphoneDenied, true)
    }
  }

  async #finishRecording(): Promise<void> {
    const audio = await this.#recorder.stop()
    this.#isRecording = false

    if (!audio || !this.#api || !this.#sessionId) return this.#setStatus('')

    this.#isBusy = true
    this.#setStatus(this.#locale.texts.status.transcribing)

    try {
      const { outcome } = await this.#api.postAudio({ sessionId: this.#sessionId, audio })
      await this.#refresh()
      this.#setStatus(HANDOFF_OUTCOME.includes(outcome) ? this.#locale.texts.status.handedOff : '')
    } catch (error) {
      this.#setStatus(toAudioFailureMessage(error, this.#locale.texts), true)
    } finally {
      this.#isBusy = false
      this.#render()
    }
  }

  async #submit(text: string): Promise<void> {
    if (!this.#api || !this.#sessionId || this.#isBusy) return

    this.#isBusy = true
    this.#render()

    try {
      const { outcome } = await this.#api.postMessage({ sessionId: this.#sessionId, text })
      await this.#refresh()
      this.#setStatus(HANDOFF_OUTCOME.includes(outcome) ? this.#locale.texts.status.handedOff : '')
    } catch {
      this.#setStatus(this.#locale.texts.status.sendFailed, true)
    } finally {
      this.#isBusy = false
      this.#render()
    }
  }
}

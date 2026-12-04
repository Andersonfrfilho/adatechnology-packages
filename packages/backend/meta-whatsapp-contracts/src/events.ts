import type {
  WhatsAppMessage,
  WhatsAppMessageReferral,
  WhatsAppPhoneNumberQualityUpdate,
  WhatsAppStatus,
  WhatsAppTemplateStatusUpdate,
} from './webhook.types'
import type { ConversationSession, SessionMode } from './conversation.types'

export type MessageHookOutcome = { outcome: 'handled' } | { outcome: 'continue' }

// Ganchos de extensão do host — é aqui, e só aqui, que a regra de negócio do produto entra
// (ver rules/packages/pluggable-module.md, "as únicas portas permitidas"). O módulo nunca decide
// sozinho o que fazer com uma mensagem; ele delega e respeita o outcome devolvido.
//
// 'handled': o host já respondeu/tratou a mensagem — o módulo não segue com seu próprio
//   processamento padrão (ex.: não encaminha para o interpretador de fluxo).
// 'continue': o host apenas observou — o módulo segue com o fluxo normal (motor de fluxo, se
//   `features.flowEngine` estiver ligado).
/** O que se sabe de quem mandou a mensagem, além do número. */
export type InboundContact = {
  /** Nome que a pessoa escolheu no WhatsApp dela. Ausente quando ela não definiu um. */
  readonly profileName?: string
}

/** Entrada de `onReferralReceived`: uma mensagem que veio de um anúncio "clique para o WhatsApp". */
export type InboundReferralParams = {
  readonly companyId: string
  readonly referral: WhatsAppMessageReferral
  readonly message: WhatsAppMessage
  /** `null` quando a conversa ainda não tem sessão gravada. */
  readonly session: ConversationSession | null
  readonly contact: InboundContact
}

export interface MetaWhatsAppHooks {
  /**
   * `contact` traz o nome de perfil de quem mandou, quando a Meta o envia. Terceiro parâmetro e
   * opcional para não quebrar host que já implementa o hook com dois — quem não usa, ignora.
   */
  onMessageReceived?: (
    message: WhatsAppMessage,
    session: ConversationSession,
    contact?: InboundContact,
  ) => Promise<MessageHookOutcome>
  onStatusUpdate?: (status: WhatsAppStatus, session: ConversationSession | null) => Promise<void>
  onSessionExpired?: (session: ConversationSession) => Promise<void>
  // Disparado quando um handoff humano é solicitado (cliente pediu atendente, ou o fluxo decidiu
  // encaminhar) — o host decide como notificar (fila, Slack, etc.); o módulo só marca o estado.
  onHumanRequested?: (session: ConversationSession) => Promise<void>
  /**
   * Mídia recebida do cliente, já persistida como mensagem e pronta para ser copiada da Meta para
   * o storage do host — normalmente enfileirando um job.
   *
   * Hook próprio, e não parte do `onMessageReceived`, porque aquele pertence ao fluxo do bot: ele
   * nem é chamado quando a conversa está em atendimento humano, que é exatamente quando o cliente
   * manda documento para o atendente. Ligar ingestão lá perderia esses arquivos em silêncio.
   *
   * A URL de download da Meta expira, então quem implementa deve tratar como trabalho urgente.
   */
  onMediaReceived?: (media: InboundMediaDescriptor) => Promise<void>
  /**
   * Mensagem recebida com `referral` (clique em anúncio "clique para o WhatsApp"): é por aqui que o
   * host registra a atribuição (`referral.ctwa_clid`, `source_id`, `source_url`).
   *
   * Hook próprio, e não parte do `onMessageReceived`, porque aquele nem é chamado com a conversa em
   * atendimento humano — e o clique no anúncio vale igual com atendente na conversa. Roda antes da
   * checagem de modo, uma vez por mensagem com `referral`. Erro lançado sobe e a fila reenvia.
   *
   * O conteúdo de `referral` e o número de quem escreveu nunca vão para log do módulo.
   */
  onReferralReceived?: (params: InboundReferralParams) => Promise<void>
  /**
   * Falha ao enviar UM arquivo da biblioteca num nó `send_media`.
   *
   * O erro é entregue aqui em vez de propagado porque um PDF que não subiu não pode travar a
   * conversa num nó automático — o cliente ficaria parado sem nenhuma mensagem. O módulo segue
   * para o próximo arquivo e para o próximo nó; observar e alertar é do host.
   */
  onFlowMediaError?: (error: unknown, details: { flowKey: string; nodeId: string; uploadId: string }) => void
  /**
   * Falha ao enviar a vitrine de produtos num nó `send_product_list`.
   *
   * Hook próprio, e não o de mídia: aqui não há `uploadId` — o que falhou foi a montagem da
   * vitrine a partir do catálogo, e o host precisa saber qual nó ficou mudo.
   */
  onFlowProductListError?: (error: unknown, details: { flowKey: string; nodeId: string }) => void
  /**
   * Transcrição de áudio falhou de forma **retriável** (cota estourada, rede, 5xx) — o áudio segue
   * transcritível e alguém precisa tentar de novo.
   *
   * É hook, e não exceção propagada, porque a mídia JÁ foi copiada para o storage quando isto
   * acontece: deixar o erro subir marcaria a ingestão inteira como falha e o job reprocessaria o
   * download de um binário que está salvo. E é hook, e não retentativa interna, porque o módulo não
   * tem fila — quem sabe reenfileirar com atraso é o host, que já tem uma.
   *
   * Sem implementar, o áudio fica com `transcription_status = 'pending'` e nada o retoma: a
   * transcrição não se perde nem mente, mas só sai se pedirem sob demanda.
   */
  onTranscriptionDeferred?: (details: TranscriptionDeferredDescriptor) => Promise<void> | void
  /**
   * A Meta mudou o status de um template (aprovado, rejeitado, pausado).
   *
   * É um evento de conta, não de conversa: não tem `session` nem número de cliente, e chega mesmo
   * quando nenhuma conversa está acontecendo. Sem implementar, a única forma de descobrir que um
   * template foi rejeitado é alguém abrir o painel da Meta e reparar.
   */
  onTemplateStatusUpdate?: (update: WhatsAppTemplateStatusUpdate) => Promise<void> | void
  /**
   * Qualidade ou limite de envio do número mudou (`FLAGGED` = qualidade caiu e o número corre risco
   * de restrição; `DOWNGRADE` = teto de envio reduzido).
   *
   * Vale tratar como alerta operacional: quando vira restrição de fato, as mensagens já estão
   * falhando, e o histórico de qualidade que explicaria a queda tem retenção curta no painel.
   */
  onPhoneNumberQualityUpdate?: (update: WhatsAppPhoneNumberQualityUpdate) => Promise<void> | void
  /**
   * Chegou um `field` que este módulo não sabe tratar — ou um que sabe, mas com corpo fora do
   * schema (versão nova da Cloud API, campo assinado sem handler).
   *
   * Existe para que o webhook nunca seja um buraco negro: descartar em silêncio é indistinguível de
   * webhook que parou de chegar, e foi assim que os eventos de template ficaram invisíveis até
   * alguém procurar. Observar aqui é do host; o módulo não decide que é erro.
   */
  onUnhandledWebhookEvent?: (details: UnhandledWebhookEventDescriptor) => Promise<void> | void
  /**
   * A Meta recusou um envio que o módulo tentou fazer **reagindo a este webhook** — resposta do bot,
   * mídia de um nó, template. Recusa determinística: token sem escopo, conta barrada de mandar para
   * o país, payload inválido.
   *
   * É hook, e não exceção propagada, porque a exceção viraria resposta não-2xx no webhook e a Meta
   * reentregaria o evento. Numa recusa assim a reentrega falha idêntica, indefinidamente — e webhook
   * que falha com frequência a Meta desativa, derrubando o canal inteiro por uma causa que
   * retentativa nenhuma corrige. Falha de rede e timeout continuam subindo: aquelas a reentrega
   * resolve.
   *
   * A mensagem do cliente já está gravada quando isto dispara; o que se perdeu foi a reação a ela.
   * Sem implementar, a recusa fica só no `payload` da mensagem e ninguém é avisado na hora.
   */
  onInboundEffectRejected?: (details: InboundEffectRejectedDescriptor) => Promise<void> | void
  /**
   * A conversa mudou de dono: um atendente assumiu (`takeover`), devolveu ao bot (`release`) ou
   * alguém pediu atendimento humano (`human-requested`). Carrega quem fez (`actorId`) para o host
   * gravar trilha de auditoria.
   *
   * Dispara DEPOIS de a mudança estar gravada. Erro lançado aqui sobe para quem chamou o use case —
   * a mudança não é desfeita, mas o host fica sabendo que a auditoria não foi escrita.
   */
  onConversationModeChanged?: (change: ConversationModeChange) => Promise<void> | void
  /**
   * Falha do runner de fluxo DEPOIS de a posição da conversa já ter sido gravada (tipicamente o
   * envio da pergunta). Entregue aqui em vez de propagada: relançar faria a fila reprocessar a mesma
   * mensagem como resposta ao nó seguinte. Ausente, o erro é relançado.
   */
  onFlowRunnerError?: (error: unknown, details: FlowRunnerErrorDetails) => Promise<void> | void
}

export type ConversationModeChangeKind = 'takeover' | 'release' | 'human-requested'

export type ConversationModeChange = {
  readonly companyId: string
  readonly whatsappNumber: string
  readonly kind: ConversationModeChangeKind
  /** Modo da conversa depois da mudança. `human-requested` não troca o modo — repete o atual. */
  readonly mode: SessionMode
  /** Atendente responsável depois da mudança; `null` com o bot. */
  readonly assignedUserId: string | null
  /** Quem fez a mudança, como o host o identifica. `null` = o próprio sistema (bot, fluxo, cliente). */
  readonly actorId: string | null
  readonly occurredAt: Date
}

export type UnhandledWebhookEventDescriptor = {
  /** O `changes[].field` como a Meta mandou; `undefined` quando o payload nem trouxe o campo. */
  readonly field: string | undefined
  /** Por que não foi tratado: sem handler para o field, ou corpo que não bate com o schema dele. */
  readonly reason: 'unknown-field' | 'invalid-shape'
  /** O `value` cru, para diagnóstico. Nunca logar inteiro: pode conter dado de cliente. */
  readonly value: unknown
}

export type TranscriptionDeferredDescriptor = {
  readonly companyId: string
  readonly messageId: string
  readonly whatsappNumber: string
  /** Onde o áudio já está salvo — quem retomar lê daqui, não da Meta (cuja URL expira). */
  readonly uploadId: string
  /** Do `Retry-After` do engine, quando informado. É o intervalo mínimo a respeitar. */
  readonly retryAfterSeconds?: number
  readonly reason: 'rate-limited' | 'transient-failure'
  readonly error: unknown
}

export type InboundMediaDescriptor = {
  readonly companyId: string
  readonly messageId: string
  readonly whatsappNumber: string
  /** ID da mídia na Meta — a origem do download, que expira. */
  readonly sourceMediaId: string
  readonly mimeType: string
  readonly filename?: string
}

export type InboundEffectRejectedDescriptor = {
  readonly companyId: string
  /** Se a recusa veio reagindo a uma mensagem do cliente ou a um status de entrega. */
  readonly kind: 'message' | 'status'
  /** Número do cliente. É PII: serve para agir sobre a conversa, não para ir ao log cru. */
  readonly whatsappNumber: string | undefined
  /** Código da recusa (`WHATSAPP_NETWORK_ERROR` e `WHATSAPP_TIMEOUT` nunca aparecem: são retriáveis). */
  readonly code: string
  readonly error: unknown
}

export type FlowRunnerErrorDetails = {
  readonly companyId: string
  readonly whatsappNumber: string
  readonly flowKey: string | null
  readonly nodeId: string | null
  /**
   * Em que passo falhou: enviar o nó, saltar de fluxo, ciclo de nós automáticos, o encaminhamento
   * (fila ou ganchos), ou qualquer outro ponto do turno depois de a mensagem ter sido marcada como
   * tratada (`turn`) — nesse caso ela não é reprocessada. `text`: um resolvedor de texto do host
   * (`FlowConfigText`) falhou e valeu o texto padrão; `validate-answer`: o validador de resposta do
   * host falhou e a resposta foi aceita pela validação do pacote.
   */
  readonly stage: 'render' | 'cross-flow' | 'max-steps' | 'handoff' | 'turn' | 'text' | 'validate-answer'
  /**
   * Presente quando a falha foi o envio de uma mensagem do robô (com `stage` `render` ou `turn`): quantas
   * tentativas houve e se a falha era do tipo que se repete. É o que o host usa para avisar a equipe
   * ("o robô não conseguiu responder") em vez de o cliente ficar sem resposta sem ninguém saber.
   */
  readonly send?: FlowSendFailureDetails
}

export type FlowSendFailureDetails = {
  /** Tentativas feitas, contando a primeira (1 = sem retentativa). */
  readonly attempts: number
  readonly messageKind: 'text' | 'interactive'
  /** `true` quando as tentativas acabaram numa falha repetível (rede); `false` quando a falha nem era. */
  readonly isTransient: boolean
}

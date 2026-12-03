/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * O pacote não faz `fetch`: o host implementa estas interfaces (sobre as rotas do
 * `content-module`, um BFF, ou o que tiver) e injeta no `ContentProvider`.
 */

import type {
  BulkModerationAction,
  BulkModerationResult,
  CommunityModeration,
  CommunityPost,
  ContentSettings,
  CreateCommunityPostInput,
  CreateFromTemplateInput,
  CreatePostInput,
  CreateRecurrenceInput,
  Paginated,
  Post,
  PostCounts,
  PostOrigin,
  PostOriginFilter,
  PostReport,
  PostReportWithPost,
  ReportStatus,
  PostSortField,
  PostStatus,
  PostSummary,
  PublicPost,
  PublicPostSummary,
  PublishPostInput,
  RecurrenceRule,
  RepublishPostInput,
  SaveAsTemplateInput,
  TagCount,
  UpdateCommunityPostInput,
  UpdatePostInput,
  UpdateRecurrenceInput,
} from '@adatechnology/content-contracts'
import type { ReactNode } from 'react'

/** Origem das contagens; ausente: `staff`, como a API sempre respondeu. */
export type CountPostsParams = { readonly origin?: PostOriginFilter }

export type ListPostsParams = {
  readonly page?: number
  readonly pageSize?: number
  readonly status?: PostStatus
  /** Uma tag, ou várias separadas por vírgula (basta ter uma). */
  readonly tag?: string
  readonly search?: string
  readonly sort?: PostSortField
  readonly order?: 'asc' | 'desc'
  /** `true`: só modelos. */
  readonly isTemplate?: boolean
  /** Só com a moderação injetada; ausente, o servidor devolve só posts da equipe. */
  readonly origin?: PostOriginFilter
}

/** `expectedUpdatedAt`: o `updatedAt` que a tela leu; o host o repassa no corpo e o servidor responde 409 se o post mudou. */
export type RejectPostParams = { readonly id: string; readonly note: string; readonly expectedUpdatedAt?: string }
export type UnpublishCommunityPostParams = { readonly id: string; readonly note?: string }
export type ModeratePostsParams = {
  readonly action: BulkModerationAction
  readonly ids: readonly string[]
  readonly note?: string
  /** Por id do lote: o `updatedAt` lido na lista. */
  readonly expectedUpdatedAt?: Readonly<Record<string, string>>
}
export type ListReportsParams = {
  readonly status: ReportStatus
  readonly page?: number
  readonly pageSize?: number
}

export type ContentAdminApi = {
  listPosts(params: ListPostsParams): Promise<Paginated<PostSummary>>
  getPost(id: string): Promise<Post>
  createPost(input: CreatePostInput): Promise<Post>
  updatePost(id: string, input: UpdatePostInput): Promise<Post>
  publishPost(id: string, input?: PublishPostInput): Promise<Post>
  unpublishPost(id: string): Promise<Post>
  archivePost(id: string): Promise<void>
  /** Ausente: a lista não tem abas por situação nem contagens (filtro de status em lista suspensa). */
  /** `origin` acompanha a origem escolhida na lista, para o número da aba bater com as linhas. */
  countPosts?(params?: CountPostsParams): Promise<PostCounts>
  /** Ausente: sem "Salvar como modelo" e sem a aba Modelos. */
  saveAsTemplate?(id: string, input?: SaveAsTemplateInput): Promise<Post>
  createFromTemplate?(id: string, input?: CreateFromTemplateInput): Promise<Post>
  /** Ausente: sem "Republicar". */
  republishPost?(id: string, input?: RepublishPostInput): Promise<Post>
  /** Ausentes: sem o painel de publicação automática (recorrência). */
  listRecurrences?(): Promise<readonly RecurrenceRule[]>
  createRecurrence?(input: CreateRecurrenceInput): Promise<RecurrenceRule>
  updateRecurrence?(id: string, input: UpdateRecurrenceInput): Promise<RecurrenceRule>
  removeRecurrence?(id: string): Promise<void>
  /** Ausente: o filtro de tag vira campo livre e o editor não sugere tags. */
  listTags?(): Promise<readonly TagCount[]>
  /** Upload genérico de foto; ausente, o editor cai em `uploadCoverImage`. */
  uploadImage?(file: File): Promise<{ readonly url: string; readonly key: string }>
  /** Ausente: a capa é só por URL — sem alvo de upload que sempre falharia. */
  uploadCoverImage?(file: File): Promise<{ readonly url: string; readonly key: string }>
  /**
   * Moderação de posts dos hóspedes. Ausentes, o painel é o de sempre: sem filtro de origem, sem a
   * aba "Aguardando aprovação", sem configurações nem denúncias.
   */
  approvePost?(id: string, expectedUpdatedAt?: string): Promise<Post>
  rejectPost?(params: RejectPostParams): Promise<Post>
  unpublishCommunityPost?(params: UnpublishCommunityPostParams): Promise<Post>
  moderatePosts?(params: ModeratePostsParams): Promise<BulkModerationResult>
  getSettings?(): Promise<ContentSettings>
  updateSettings?(settings: ContentSettings): Promise<ContentSettings>
  listReports?(params: ListReportsParams): Promise<Paginated<PostReportWithPost>>
  resolveReport?(id: string): Promise<PostReport>
}

export type CommunityLimits = {
  readonly maxImagesPerPost: number
  readonly dailyLimit: number
  /**
   * Modo de moderação da empresa (`GET /community/settings`). Ausente: o aviso de publicação não diz
   * quando a história aparece, só que ficará pública.
   */
  readonly moderation?: CommunityModeration
}

/**
 * Porta do hóspede ("Minhas histórias"): o host implementa sobre `/community/posts` com a sessão do
 * hóspede. Separada das portas do painel e do site. Rejeita com erro que traga `statusCode`/`code` e,
 * quando houver, `publicDetails` (`ContentError`).
 */
export type CommunityContentProvider = {
  listOwnPosts(params?: { readonly page?: number; readonly pageSize?: number }): Promise<Paginated<CommunityPost>>
  getOwnPost(id: string): Promise<CommunityPost>
  createPost(input: CreateCommunityPostInput): Promise<CommunityPost>
  updatePost(id: string, input: UpdateCommunityPostInput): Promise<CommunityPost>
  submitPost(params: { readonly id: string; readonly termsAccepted: boolean }): Promise<CommunityPost>
  deletePost(id: string): Promise<void>
  uploadImage(file: File): Promise<{ readonly url: string; readonly key?: string }>
  /** Ausente: sem teto de fotos no diálogo (o servidor recusa o excesso). */
  getLimits?(): Promise<CommunityLimits>
  /** Nome sugerido no campo "como seu nome aparece" (primeiro nome + inicial). */
  readonly defaultDisplayName?: string
}

export type ListPublishedPostsParams = {
  readonly page?: number
  readonly pageSize?: number
  readonly tag?: string
  /** Ausente: só posts da equipe (o padrão do servidor). */
  readonly origin?: PostOrigin
}

export type ReportPostParams = {
  readonly postId: string
  /** 3 a 300 caracteres, já aparado. */
  readonly reason: string
}

export type ContentPublicApi = {
  listPublishedPosts(params: ListPublishedPostsParams): Promise<Paginated<PublicPostSummary>>
  /** Rejeita (ou resolve `undefined`) quando o post não existe ou não está no ar. */
  getPublishedPost(slug: string): Promise<PublicPost | undefined>
  /** Ausente: a página de lista não mostra o filtro de tags. */
  listTags?(): Promise<readonly TagCount[]>
  /**
   * `true`: a lista mostra as abas "Da casa" e "Dos hóspedes". Ausente ou `false`: a página é
   * exatamente a de só equipe. O host liga conforme a configuração do módulo de conteúdo.
   */
  isCommunityEnabled?: boolean
  /**
   * Ausente: sem o botão "Denunciar". Rejeita com erro que traga `statusCode` e/ou `code`
   * (`ContentError`): 429 vira "muitas denúncias", `CONTENT_POST_NOT_FOUND` vira "indisponível".
   */
  reportPost?(params: ReportPostParams): Promise<void>
}

export type RenderLinkProps = {
  readonly href: string
  readonly className?: string
  readonly children: ReactNode
  readonly 'aria-current'?: 'page'
  readonly 'aria-label'?: string
  readonly rel?: string
}

/** Troca o `<a>` pelo `Link` do roteador do host (Next, React Router…) sem o pacote conhecê-lo. */
export type RenderLink = (props: RenderLinkProps) => ReactNode

export type DateTimeInputProps = {
  readonly id: string
  readonly label: string
  /** Formato `YYYY-MM-DDTHH:mm` (hora local, 24h), ou vazio. */
  readonly value: string
  readonly onChange: (value: string) => void
}

/** Troca o `<input type="datetime-local">` nativo pelo seletor de data e hora do host. */
export type RenderDateTimeInput = (props: DateTimeInputProps) => ReactNode

export type SelectInputProps = {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly options: readonly { readonly id: string; readonly label: string }[]
  readonly onChange: (value: string) => void
}

/** Troca o `<select>` nativo pelo menu de seleção do host. */
export type RenderSelect = (props: SelectInputProps) => ReactNode

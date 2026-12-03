/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Moderação no painel: sem as portas o painel é o de sempre; com elas, filtro, fila, revisão, lote,
 * configurações e denúncias.
 */

import { describe, expect, it } from 'bun:test'
import type { Post, PostReport, PostReportWithPost } from '@adatechnology/content-contracts'
import { renderToStaticMarkup } from 'react-dom/server'

import { ContentProvider } from '../providers/ContentProvider'
import type { ContentAdminApi } from '../providers/types'
import { CommunityReportRow } from './CommunityReportRow'
import { CommunityReviewActions } from './CommunityReviewActions'
import { CommunityReviewBody } from './CommunityReviewBody'
import { ContentWorkspace } from './ContentWorkspace'
import { ModerationBatchBar } from './ModerationBatchBar'
import { ModerationNoteDialog } from './ModerationNoteDialog'
import type { ToastState } from '../hooks/useToast'
import { NumberStepper } from './NumberStepper'
import { SegmentedControl } from './SegmentedControl'
import { Toast } from './Toast'

const adminApi = (extra: Partial<ContentAdminApi> = {}): ContentAdminApi => ({
  listPosts: async () => ({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }),
  getPost: async () => ({}) as Post,
  createPost: async () => ({}) as Post,
  updatePost: async () => ({}) as Post,
  publishPost: async () => ({}) as Post,
  unpublishPost: async () => ({}) as Post,
  archivePost: async () => undefined,
  countPosts: async () => ({
    published: 1,
    scheduled: 0,
    draft: 0,
    archived: 0,
    templates: 0,
    pendingReview: 2,
    rejected: 0,
  }),
  ...extra,
})

const moderation: Partial<ContentAdminApi> = {
  approvePost: async () => ({}) as Post,
  rejectPost: async () => ({}) as Post,
  unpublishCommunityPost: async () => ({}) as Post,
  moderatePosts: async () => ({ succeeded: [], failed: [] }),
  getSettings: async () => ({ communityModeration: 'before', communityDailyLimit: 3, maxImagesPerPost: 12 }),
  updateSettings: async (settings) => settings,
  listReports: async () => ({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 0 } }),
  resolveReport: async () => ({}) as PostReport,
}

const renderWorkspace = (api: ContentAdminApi) =>
  renderToStaticMarkup(
    <ContentProvider adminApi={api}>
      <ContentWorkspace />
    </ContentProvider>,
  )

describe('painel sem as portas de moderação', () => {
  it('fica como antes: sem filtro de origem, sem fila, sem atalhos', () => {
    const html = renderWorkspace(adminApi())
    expect(html).not.toContain('adc-origin-filter')
    expect(html).not.toContain('radiogroup')
    expect(html).not.toContain('adc-moderation-nav')
    expect(html).not.toContain('Aguardando aprovação')
    expect(html).toContain('Publicados')
  })
})

describe('painel com moderação', () => {
  const html = renderWorkspace(adminApi(moderation))

  it('filtro de origem Todos / Da casa / Dos hóspedes, sem rádio nativo', () => {
    expect(html).toContain('adc-origin-filter')
    expect(html).toContain('role="radiogroup"')
    for (const label of ['Todos', 'Da casa', 'Dos hóspedes']) expect(html).toContain(label)
    expect(html).not.toContain('type="radio"')
  })

  it('aba Aguardando aprovação e atalhos de configurações e denúncias', () => {
    expect(html).toContain('Aguardando aprovação')
    expect(html).toContain('Posts dos hóspedes: configurações')
    expect(html).toContain('Denúncias')
  })

  it('só configurações quando a porta de denúncias não existe', () => {
    const withoutReports = { ...moderation, listReports: undefined }
    const partial = renderWorkspace(adminApi(withoutReports))
    expect(partial).toContain('Posts dos hóspedes: configurações')
    expect(partial).not.toContain('>Denúncias<')
  })
})

const communityPost: Post = {
  id: 'p1',
  companyId: 'c1',
  slug: 'historia',
  shortId: 'abc123',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  origin: 'community',
  authorAccountId: 'acc-1',
  authorDisplayName: 'Maria S.',
  authorReferenceMonth: '2026-03',
  reviewNote: null,
  termsAcceptedAt: '2026-12-01T10:00:00.000Z',
  submittedAt: '2026-12-01T10:00:00.000Z',
  pendingRevision: null,
  openReportCount: 0,
  title: 'Título no ar',
  status: 'published',
  body: 'Texto no ar',
} as unknown as Post

describe('revisão de post de hóspede', () => {
  const render = (post: Post, actions = <span>acoes</span>) =>
    renderToStaticMarkup(
      <ContentProvider>
        <CommunityReviewBody post={post} actions={actions} />
      </ContentProvider>,
    )

  it('é leitura: nenhum campo editável e o autor aparece sem contato', () => {
    const html = render(communityPost)
    expect(html).toContain('Título no ar')
    expect(html).toContain('Maria S.')
    expect(html).not.toContain('<textarea')
    expect(html).not.toContain('<input')
    expect(html).not.toContain('acc-1')
  })

  it('edição pendente mostra a versão no ar e a proposta lado a lado', () => {
    const html = render({
      ...communityPost,
      pendingRevision: {
        title: 'Título proposto',
        excerpt: null,
        body: 'Texto proposto',
        state: 'pending',
        submittedAt: '2026-12-02T10:00:00.000Z',
      },
    })
    expect(html).toContain('Versão no ar')
    expect(html).toContain('Edição proposta')
    expect(html).toContain('Texto no ar')
    expect(html).toContain('Texto proposto')
    expect(html).toContain('Título proposto')
  })

  it('edição recusada não abre o comparativo', () => {
    const html = render({
      ...communityPost,
      pendingRevision: {
        title: 'x',
        excerpt: null,
        body: 'y',
        state: 'rejected',
        submittedAt: '2026-12-02T10:00:00.000Z',
      },
    })
    expect(html).not.toContain('Edição proposta')
  })
})

describe('botões de moderação', () => {
  const render = (available: Parameters<typeof CommunityReviewActions>[0]['available']) =>
    renderToStaticMarkup(
      <ContentProvider>
        <CommunityReviewActions available={available} isBusy={false} error={undefined} onDecide={() => undefined} />
      </ContentProvider>,
    )

  it('mostra só o que o estado permite', () => {
    const html = render({ approve: true, reject: true, unpublish: false, archive: true })
    expect(html).toContain('Aprovar')
    expect(html).toContain('Recusar')
    expect(html).toContain('Arquivar')
    expect(html).not.toContain('Despublicar')
  })

  it('motivo da recusa é obrigatório e limitado a 500', () => {
    const html = renderToStaticMarkup(
      <ContentProvider>
        <ModerationNoteDialog
          title="Recusar post"
          confirmLabel="Recusar"
          isRequired
          onConfirm={() => undefined}
          onClose={() => undefined}
        />
      </ContentProvider>,
    )
    expect(html).toContain('maxLength="500"')
    expect(html).toContain('Motivo (o hóspede vai ver)')
    expect(html).toContain('0 de 500')
  })
})

describe('lote de moderação', () => {
  const render = (tab: 'pending_review' | 'published') =>
    renderToStaticMarkup(
      <ContentProvider adminApi={adminApi(moderation)}>
        <ModerationBatchBar ids={['a', 'b']} tab={tab} onClearSelection={() => undefined} onDone={() => undefined} />
      </ContentProvider>,
    )

  it('na fila: aprovar, recusar e arquivar', () => {
    const html = render('pending_review')
    expect(html).toContain('Selecionados: 2')
    for (const label of ['Aprovar', 'Recusar', 'Arquivar']) expect(html).toContain(label)
    expect(html).not.toContain('Despublicar')
  })

  it('no ar: despublicar e arquivar', () => {
    const html = render('published')
    expect(html).toContain('Despublicar')
    expect(html).toContain('Arquivar')
    expect(html).not.toContain('Aprovar')
  })
})

describe('controles de configuração', () => {
  it('escolha em botões com role radio e o selecionado marcado', () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        label="Moderação"
        value="before"
        onChange={() => undefined}
        options={[
          { id: 'before', label: 'Aprovar antes' },
          { id: 'after', label: 'Publicar direto' },
        ]}
      />,
    )
    expect(html).toContain('role="radiogroup"')
    expect(html).toMatch(/role="radio" aria-checked="true" tabindex="0"[^>]*>Aprovar antes/)
    expect(html).toMatch(/role="radio" aria-checked="false" tabindex="-1"[^>]*>Publicar direto/)
    expect(html).not.toContain('type="radio"')
  })

  it('stepper: sem input number, − desabilitado no mínimo e intervalo dito', () => {
    const html = renderToStaticMarkup(
      <ContentProvider>
        <NumberStepper label="Posts por dia" value={1} min={1} max={50} onChange={() => undefined} />
      </ContentProvider>,
    )
    expect(html).not.toContain('type="number"')
    expect(html).toMatch(/aria-label="Diminuir" disabled=""/)
    expect(html).not.toMatch(/aria-label="Aumentar" disabled=""/)
    expect(html).toContain('De 1 a 50')
  })
})

describe('aviso de ação (toast)', () => {
  const render = (toast: ToastState | undefined) =>
    renderToStaticMarkup(
      <ContentProvider>
        <Toast toast={toast} onDismiss={() => undefined} />
      </ContentProvider>,
    )

  it('sucesso é status educado; erro é alert; ambos com botão Fechar', () => {
    const success = render({ id: 1, kind: 'success', text: 'Post aprovado.' })
    expect(success).toContain('role="status"')
    expect(success).toContain('Post aprovado.')
    expect(success).toContain('aria-label="Fechar"')
    const failure = render({ id: 2, kind: 'error', text: 'Não foi possível concluir a ação. Tente de novo.' })
    expect(failure).toContain('role="alert"')
    expect(failure).toContain('adc-toast--error')
  })

  it('sem aviso não renderiza nada', () => {
    expect(render(undefined)).toBe('')
  })
})

describe('denúncias', () => {
  const report: PostReportWithPost = {
    id: 'r1',
    postId: 'p1',
    post: { id: 'p1', title: 'Relato <da trilha>', slug: 'relato-da-trilha' },
    reason: 'Conteúdo impróprio',
    createdAt: '2026-12-01T10:00:00.000Z',
    resolvedAt: null,
    resolvedBy: null,
  }
  const render = (value: PostReportWithPost, links: { adminHref?: string; siteHref?: string } = {}) =>
    renderToStaticMarkup(
      <ContentProvider>
        <ul>
          <CommunityReportRow
            report={value}
            isBusy={false}
            onOpenPost={() => undefined}
            onResolve={() => undefined}
            {...links}
          />
        </ul>
      </ContentProvider>,
    )

  it('aberta: motivo, link para o post e marcar como resolvida', () => {
    const html = render(report)
    expect(html).toContain('Conteúdo impróprio')
    expect(html).toContain('Abrir o post')
    expect(html).toContain('Marcar como resolvida')
  })

  it('mostra o título do post (escapado) como link para o painel e "Abrir no site" em aba nova', () => {
    const html = render(report, { adminHref: '/painel/novidades/p1', siteHref: '/blog/relato-da-trilha' })
    expect(html).toContain('href="/painel/novidades/p1"')
    expect(html).toContain('Relato &lt;da trilha&gt;')
    expect(html).toContain('href="/blog/relato-da-trilha"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain('Abrir no site')
  })

  it('sem links do host: título é botão que abre o post e não há "Abrir no site"', () => {
    const html = render(report)
    expect(html).toContain('Relato &lt;da trilha&gt;')
    expect(html).not.toContain('Abrir no site')
  })

  it('resolvida não oferece resolver de novo', () => {
    const html = render({ ...report, resolvedAt: '2026-12-02T10:00:00.000Z', resolvedBy: 'u1' })
    expect(html).not.toContain('Marcar como resolvida')
    expect(html).toContain('Resolvida')
  })
})

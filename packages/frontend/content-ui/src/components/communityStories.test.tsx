/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * "Minhas histórias": estados da lista e do editor.
 */

import { describe, expect, it } from 'bun:test'
import type { CommunityPost } from '@adatechnology/content-contracts'
import { renderToStaticMarkup } from 'react-dom/server'

import { ContentProvider } from '../providers/ContentProvider'
import type { CommunityContentProvider } from '../providers/types'
import { CommunityPublicNotice } from './CommunityPublicNotice'
import { CommunityStoriesPage } from './CommunityStoriesPage'
import { CommunityStoryEditor } from './CommunityStoryEditor'
import { CommunityStoryItem } from './CommunityStoryItem'

const basePost: CommunityPost = {
  id: 'p1',
  shortId: 'abc123',
  slug: 'minha-historia',
  title: 'Minha história',
  excerpt: null,
  body: 'Texto',
  coverImageUrl: null,
  status: 'draft',
  displayName: 'Maria S.',
  reviewNote: null,
  pendingRevision: null,
  publishedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
}

const revision = { title: 'Novo', excerpt: null, body: 'Novo texto', submittedAt: '2026-12-02T10:00:00.000Z' }

const communityApi = (extra: Partial<CommunityContentProvider> = {}): CommunityContentProvider => ({
  listOwnPosts: async () => ({ data: [], pagination: { page: 1, pageSize: 50, total: 0, totalPages: 0 } }),
  getOwnPost: async () => basePost,
  createPost: async () => basePost,
  updatePost: async () => basePost,
  submitPost: async () => basePost,
  deletePost: async () => undefined,
  uploadImage: async () => ({ url: 'https://cdn.example/a.webp' }),
  ...extra,
})

const renderItem = (post: CommunityPost) =>
  renderToStaticMarkup(
    <ContentProvider>
      <ul>
        <CommunityStoryItem post={post} onEdit={() => undefined} onDelete={() => undefined} />
      </ul>
    </ContentProvider>,
  )

describe('item da lista de histórias', () => {
  it('rascunho: pílula, editar e excluir', () => {
    const html = renderItem(basePost)
    expect(html).toContain('Rascunho')
    expect(html).toContain('Editar')
    expect(html).toContain('Excluir')
    expect(html).not.toContain('Motivo da recusa')
  })

  it('aguardando aprovação', () => {
    expect(renderItem({ ...basePost, status: 'pending_review' })).toContain('Aguardando aprovação')
  })

  it('recusado mostra o motivo da equipe', () => {
    const html = renderItem({ ...basePost, status: 'rejected', reviewNote: 'Há fotos de terceiros' })
    expect(html).toContain('Recusado')
    expect(html).toContain('Motivo da recusa: Há fotos de terceiros')
  })

  it('edição de publicado aguardando aprovação', () => {
    const html = renderItem({
      ...basePost,
      status: 'published',
      pendingRevision: { ...revision, state: 'pending' },
    })
    expect(html).toContain('Publicado')
    expect(html).toContain('Edição aguardando aprovação')
  })

  it('edição recusada traz a nota', () => {
    const html = renderItem({
      ...basePost,
      status: 'published',
      reviewNote: 'Texto fora do tema',
      pendingRevision: { ...revision, state: 'rejected' },
    })
    expect(html).toContain('Edição recusada: Texto fora do tema')
    expect(html).not.toContain('Edição aguardando aprovação')
  })
})

describe('editor da história', () => {
  const renderEditor = (api: CommunityContentProvider = communityApi({ defaultDisplayName: 'Maria S.' })) =>
    renderToStaticMarkup(
      <ContentProvider communityApi={api}>
        <CommunityStoryEditor onClose={() => undefined} />
      </ContentProvider>,
    )

  it('nome exibido vem do host, com a dica de não usar e-mail ou telefone', () => {
    const html = renderEditor()
    expect(html).toContain('value="Maria S."')
    expect(html).toContain('Como seu nome aparece no site. Não use e-mail ou telefone.')
  })

  it('sem aceitar os termos o envio fica desabilitado', () => {
    const html = renderEditor()
    expect(html).toContain('Tenho direito sobre as fotos')
    expect(html).toContain('As pessoas que aparecem nas fotos concordaram')
    expect(html).toContain('A empresa pode exibir e remover')
    expect(html).toContain('aria-checked="false"')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Enviar para aprovação/s)
  })

  it('o aviso de publicação aparece no topo, fora dos termos, junto das fotos e como primeiro item dos termos', () => {
    const html = renderEditor()
    expect(html).toContain('role="note"')
    expect(html).toContain('Sua história e as fotos ficarão públicas no site')
    expect(html.indexOf('role="note"')).toBeLessThan(html.indexOf('Texto da história'))
    expect(html).toContain('As fotos ficarão públicas no site.')
    const terms = html.slice(html.indexOf('adc-terms__list'))
    expect(terms.indexOf('Entendo que a história e as fotos ficarão públicas no site.')).toBeLessThan(
      terms.indexOf('Tenho direito sobre as fotos'),
    )
    expect(html.match(/<li>/g)).toHaveLength(4)
    expect(html).toContain('Confirmo as declarações acima')
  })

  it('salvar rascunho está sempre disponível e nada é controle nativo de marcar', () => {
    const html = renderEditor()
    expect(html).toMatch(/<button type="submit" class="adc-button">(?:(?!<\/button>).)*Salvar rascunho/s)
    expect(html).not.toContain('type="checkbox"')
  })
})

describe('página Minhas histórias', () => {
  it('abre carregando, com o botão de nova história', () => {
    const html = renderToStaticMarkup(
      <ContentProvider communityApi={communityApi()}>
        <CommunityStoriesPage />
      </ContentProvider>,
    )
    expect(html).toContain('Minhas histórias')
    expect(html).toContain('Nova história')
    expect(html).toContain('Carregando')
  })

  it('sem a porta do hóspede falha em voz alta', () => {
    expect(() =>
      renderToStaticMarkup(
        <ContentProvider>
          <CommunityStoriesPage />
        </ContentProvider>,
      ),
    ).toThrow('communityApi')
  })
})

describe('aviso de publicação', () => {
  const notice = (moderation?: 'before' | 'after') =>
    renderToStaticMarkup(
      <ContentProvider>
        <CommunityPublicNotice {...(moderation ? { moderation } : {})} />
      </ContentProvider>,
    )
  const BASE =
    'Sua história e as fotos ficarão públicas no site — qualquer pessoa poderá ver, com o nome que você escolher e o mês da estadia.'

  it('moderação depois (after): diz que aparece assim que enviar', () => {
    const html = notice('after')
    expect(html).toContain(BASE)
    expect(html).toContain('Ela aparece no site assim que você enviar.')
    expect(html).not.toContain('depois que a equipe aprovar')
  })

  it('moderação antes (before): diz que aparece depois que a equipe aprovar', () => {
    const html = notice('before')
    expect(html).toContain(BASE)
    expect(html).toContain('Ela aparece depois que a equipe aprovar.')
    expect(html).not.toContain('assim que você enviar')
  })

  it('modo desconhecido: só diz que fica público, sem prometer quando', () => {
    const html = notice()
    expect(html).toContain(BASE)
    expect(html).not.toContain('Ela aparece')
  })
})

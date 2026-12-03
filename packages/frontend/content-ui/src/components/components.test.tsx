/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Renderização no servidor (sem DOM) das peças públicas: o corpo do post não vira HTML cru.
 */

import { describe, expect, it } from 'bun:test'
import type { PublicPostSummary } from '@adatechnology/content-contracts'
import { renderToStaticMarkup } from 'react-dom/server'

import { ContentProvider } from '../providers/ContentProvider'
import type { ContentAdminApi } from '../providers/types'
import { EmojiPicker } from './EmojiPicker'
import { FilePicker } from './FilePicker'
import { COMMUNITY_MARKDOWN_PROPS, MarkdownContent } from './MarkdownContent'
import { MarkdownEditor } from './MarkdownEditor'
import { PostCard } from './PostCard'
import { PostEditor } from './PostEditor'
import { PostShareBar } from './PostShareBar'

describe('MarkdownContent', () => {
  it('não injeta HTML do autor nem link perigoso', () => {
    const html = renderToStaticMarkup(
      <MarkdownContent
        markdown={'<script>alert(1)</script>\n\n[x](javascript:alert(1)) <img src=x onerror=alert(1)>'}
      />,
    )
    expect(html).not.toMatch(/<script|<img|javascript:/i)
    expect(html).toContain('&lt;script&gt;')
  })

  it('desloca títulos e põe rel nos links', () => {
    const html = renderToStaticMarkup(
      <MarkdownContent markdown={'# Oi\n\n[site](https://example.com)'} headingLevelOffset={1} />,
    )
    expect(html).toContain('<h2 id="oi">Oi</h2>')
    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).toContain('target="_blank"')
  })

  it('linkRel troca o rel dos links; o padrão segue noopener noreferrer', () => {
    const html = renderToStaticMarkup(
      <MarkdownContent markdown={'[site](https://example.com)'} linkRel="noopener noreferrer nofollow ugc" />,
    )
    expect(html).toContain('rel="noopener noreferrer nofollow ugc"')
  })

  it('texto de hóspede: nofollow ugc e link //host vira texto; http, mailto, tel e caminho relativo seguem links', () => {
    const markdown = [
      '[a](//evil.example/x)',
      '[b](/\\evil.example/x)',
      '[c](https://ok.example)',
      '[d](mailto:oi@ok.example)',
      '[e](tel:+5511999990000)',
      '[f](/caminho)',
    ].join(' ')
    const html = renderToStaticMarkup(<MarkdownContent markdown={markdown} {...COMMUNITY_MARKDOWN_PROPS} />)
    expect(html).not.toContain('evil.example')
    expect(html).toContain('<span>a</span>')
    for (const href of ['https://ok.example', 'mailto:oi@ok.example', 'tel:+5511999990000', '/caminho']) {
      expect(html).toContain(`href="${href}"`)
    }
    expect(html.match(/rel="noopener noreferrer nofollow ugc"/g)).toHaveLength(4)
  })

  it('sem a opção de hóspede o texto da equipe mantém o link //host', () => {
    const html = renderToStaticMarkup(<MarkdownContent markdown={'[a](//cdn.example/x)'} />)
    expect(html).toContain('href="//cdn.example/x"')
  })

  it('mesma saída estrutural do renderizador de string', () => {
    const html = renderToStaticMarkup(<MarkdownContent markdown={'- a\n- b\n\n> c'} />)
    expect(html).toContain('<ul><li><span>a</span></li><li><span>b</span></li></ul><blockquote><p>c</p></blockquote>')
  })
})

const summary: PublicPostSummary = {
  id: 'p1',
  slug: 'ola',
  shortId: 'abc123',
  tagLabels: {},
  title: 'Olá <mundo>',
  excerpt: 'Resumo',
  coverImageUrl: null,
  coverImageAlt: null,
  tags: ['dicas'],
  publishedAt: '2026-11-20T12:00:00.000Z',
  updatedAt: '2026-11-20T12:00:00.000Z',
  authorName: null,
  seoTitle: null,
  seoDescription: null,
  canonicalUrl: null,
  readingTimeMinutes: 4,
  origin: 'staff',
  communityAuthor: null,
}

describe('PostCard e ShareButtons', () => {
  it('card em inglês com link do host', () => {
    const html = renderToStaticMarkup(
      <ContentProvider locale="en">
        <PostCard post={summary} href="/blog/ola" />
      </ContentProvider>,
    )
    expect(html).toContain('href="/blog/ola"')
    expect(html).toContain('Olá &lt;mundo&gt;')
    expect(html).toContain('4 min read')
  })

  it('renderLink do host substitui o <a>', () => {
    const html = renderToStaticMarkup(
      <ContentProvider renderLink={({ href, children }) => <span data-href={href}>{children}</span>}>
        <PostCard post={summary} href="/blog/ola" />
      </ContentProvider>,
    )
    expect(html).toContain('data-href="/blog/ola"')
  })

  it('compartilhar sai como links simples, sem script de terceiro', () => {
    const html = renderToStaticMarkup(
      <ContentProvider>
        <PostShareBar url="https://example.com/blog/ola" title="Olá" />
      </ContentProvider>,
    )
    expect(html).toContain('href="https://wa.me/?text=')
    expect(html).toContain('rel="noopener noreferrer"')
    expect(html).not.toContain('<script')
  })

  it('barra de compartilhar: cinco redes com nome acessível, tooltip, logo inline e feedback em aria-live', () => {
    const html = renderToStaticMarkup(
      <ContentProvider>
        <PostShareBar url="https://example.com/blog/ola" title="Olá" />
      </ContentProvider>,
    )
    for (const network of ['WhatsApp', 'Facebook', 'X', 'LinkedIn', 'Telegram']) {
      expect(html).toContain(`aria-label="Compartilhar no ${network}"`)
    }
    expect(html.match(/target="_blank"/g)?.length).toBe(5)
    expect(html.match(/role="tooltip"/g)?.length).toBe(5)
    expect(html.match(/<svg/g)?.length).toBe(5)
    expect(html).toContain('aria-live="polite"')
    expect(html).not.toContain('style=')
    expect(html).not.toContain('<img')
  })

  it('networks define subconjunto e ordem; withUtm=false tira o UTM', () => {
    const html = renderToStaticMarkup(
      <ContentProvider>
        <PostShareBar url="https://example.com/blog/ola" title="Olá" networks={['telegram', 'x']} withUtm={false} />
      </ContentProvider>,
    )
    expect(html.indexOf('t.me/share')).toBeLessThan(html.indexOf('x.com/intent'))
    expect(html).not.toContain('facebook')
    expect(html).not.toContain('utm_source')
  })
})

describe('editor de corpo', () => {
  const editorHtml = (props: { showToolbar?: boolean } = {}) =>
    renderToStaticMarkup(
      <ContentProvider>
        <MarkdownEditor value="**oi**" onChange={() => undefined} labelledBy="x" {...props} />
      </ContentProvider>,
    )

  it('mostra a barra com botões rotulados e atalhos nos títulos', () => {
    const html = editorHtml()
    expect(html).toContain('role="toolbar"')
    for (const label of ['Negrito (Ctrl+B)', 'Itálico (Ctrl+I)', 'Link (Ctrl+K)', 'Imagem', 'Emoji', 'Lista numerada'])
      expect(html).toContain(`aria-label="${label}"`)
    expect(html).toContain('**oi**')
    expect(html).toContain('role="tooltip"')
    expect(html).not.toMatch(/ title=/)
  })

  it('esconde a barra por prop e mantém o textarea', () => {
    const html = editorHtml({ showToolbar: false })
    expect(html).not.toContain('role="toolbar"')
    expect(html).toContain('<textarea')
  })

  it('seletor de arquivo usa textos em pt-BR, não o do navegador', () => {
    const html = renderToStaticMarkup(
      <ContentProvider>
        <FilePicker
          labels={{ button: 'Enviar imagem', empty: 'Nenhum arquivo escolhido' }}
          accept="image/*"
          onPick={() => undefined}
        />
      </ContentProvider>,
    )
    expect(html).toContain('Enviar imagem')
    expect(html).toContain('Nenhum arquivo escolhido')
    expect(html).toMatch(/<input[^>]*hidden/)
  })

  it('emoji: categorias e grade acessíveis', () => {
    const html = renderToStaticMarkup(
      <ContentProvider>
        <EmojiPicker onPick={() => undefined} onClose={() => undefined} />
      </ContentProvider>,
    )
    expect(html).toContain('role="dialog"')
    expect(html).toContain('Rostos')
    expect(html).toContain('😀')
  })
})

describe('PostEditor: pontos de customização', () => {
  const adminApi = {
    listPosts: async () => ({ items: [], total: 0, page: 1, pageSize: 20 }),
    getPost: async () => {
      throw new Error('n/a')
    },
    createPost: async () => {
      throw new Error('n/a')
    },
    updatePost: async () => {
      throw new Error('n/a')
    },
    publishPost: async () => {
      throw new Error('n/a')
    },
    unpublishPost: async () => {
      throw new Error('n/a')
    },
    archivePost: async () => undefined,
    uploadCoverImage: async () => ({ url: 'https://x/y.png', key: 'y' }),
  } as unknown as ContentAdminApi

  const render = (props: Record<string, unknown> = {}) =>
    renderToStaticMarkup(
      <ContentProvider adminApi={adminApi}>
        <PostEditor {...props} />
      </ContentProvider>,
    )

  it('padrão: input nativo de agendamento e barra ligada', () => {
    const html = render()
    expect(html).toContain('type="datetime-local"')
    expect(html).toContain('role="toolbar"')
    expect(html).toContain('Nenhum arquivo escolhido')
  })

  it('renderDateTimeInput substitui o input nativo e recebe valor e rótulo', () => {
    const html = render({
      renderDateTimeInput: (props: { id: string; label: string; value: string }) => (
        <span data-testid="custom" id={props.id}>{`custom:${props.label}:${props.value}`}</span>
      ),
    })
    expect(html).not.toContain('datetime-local')
    expect(html).toContain('custom:Agendar para:')
  })

  it('showFormattingToolbar=false esconde a barra e volta à dica de Markdown', () => {
    const html = render({ showFormattingToolbar: false })
    expect(html).not.toContain('role="toolbar"')
    expect(html).toContain('Markdown:')
  })
})

describe('MarkdownContent com fotos', () => {
  const markdown = [
    '![a](https://x.com/a.jpg "Legenda A")',
    '![b](https://x.com/b.jpg) ![c](https://x.com/c.jpg)',
  ].join('\n\n')

  it('desenha figura e galeria com botões numerados na mesma sequência', () => {
    const html = renderToStaticMarkup(<MarkdownContent markdown={markdown} />)
    expect(html).toContain('class="adc-figure"')
    expect(html).toContain('class="adc-gallery" data-count="2"')
    expect(html).toContain('type="button"')
    expect(html).toContain('Ampliar foto 1 de 3: a')
    expect(html).toContain('Ampliar foto 3 de 3: c')
    expect(html).toContain('loading="lazy"')
    expect(html).not.toContain('role="dialog"')
  })

  it('usa o idioma do provider no rótulo do botão', () => {
    const html = renderToStaticMarkup(
      <ContentProvider locale="en">
        <MarkdownContent markdown={markdown} />
      </ContentProvider>,
    )
    expect(html).toContain('Enlarge photo 1 of 3: a')
  })
})

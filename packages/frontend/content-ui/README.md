# @adatechnology/content-ui

Telas de **blog / novidades / notícias** para React 18+: painel (lista e editor com Markdown, prévia
ao vivo, capa, tags, SEO, agendamento) e site público (card, lista com paginação e filtro de tag,
página do post com compartilhamento). Pareado com `@adatechnology/content-module`, mas não faz
`fetch`: o host injeta a API.

## Instalação

```bash
bun add @adatechnology/content-ui @adatechnology/content-contracts
```

```ts
import '@adatechnology/content-ui/styles.css'
```

## Painel

```tsx
import { ContentProvider, ContentWorkspace, type ContentAdminApi } from '@adatechnology/content-ui'

const adminApi: ContentAdminApi = {
  listPosts: (params) => http.get('/v1/content/posts', { params }),          // → { data, pagination }
  getPost: (id) => http.get(`/v1/content/posts/${id}`).then((r) => r.data),
  createPost: (input) => http.post('/v1/content/posts', input).then((r) => r.data),
  updatePost: (id, input) => http.patch(`/v1/content/posts/${id}`, input).then((r) => r.data),
  publishPost: (id, input) => http.post(`/v1/content/posts/${id}/publish`, input).then((r) => r.data),
  unpublishPost: (id) => http.post(`/v1/content/posts/${id}/unpublish`).then((r) => r.data),
  archivePost: (id) => http.delete(`/v1/content/posts/${id}`),
  listTags: () => http.get('/v1/content/posts/tags').then((r) => r.data),                // opcional
  uploadCoverImage: (file) => http.post('/v1/content/posts/cover-images', file, {         // opcional
    headers: { 'Content-Type': file.type },
  }).then((r) => r.data),
}

<ContentProvider adminApi={adminApi} locale="pt-BR" messages={{ listTitle: 'Novidades' }}>
  <ContentWorkspace newPostDefaults={{ authorName: user.name }} />
</ContentProvider>
```

`ContentWorkspace` é a tela composta (lista ↔ editor). As peças também saem soltas:

| Componente | Props |
|---|---|
| `PostList` | `onSelect(post)`, `onCreate?()`, `pageSize?`, `reloadKey?` |
| `PostEditor` | `postId?`, `defaults?`, `onSaved?(post)`, `onArchived?(post)`, `onClose?()` |
| `StatusChip` | `status` |
| `TagsInput` | `value`, `onChange`, `suggestions?`, `label` |

### Abas, modelos, republicar e publicação automática

Tudo opt-in pela API injetada (sem o método, a peça não aparece): `countPosts({ origin? })` liga as abas
**Publicados / Agendados / Rascunhos / Modelos** com contagem (o painel repassa a origem escolhida no filtro, então o número bate com a lista); `saveAsTemplate` e `createFromTemplate`
ligam "Salvar como modelo" e "Novo a partir do modelo"; `republishPost` liga "Republicar" (nova data, mesmo
link); `listRecurrences`/`createRecurrence`/`updateRecurrence`/`removeRecurrence` ligam o painel de
publicação automática na aba Modelos. Estado é sempre ícone + palavra + cor, e a dica usa o `Tooltip` do
pacote (hover e foco, nunca `title`). Para o host manter os próprios controles, o `ContentWorkspace` aceita
`renderDateTimeInput` e `renderSelect`; sem eles os diálogos usam `datetime-local` e `<select>` nativos.

A lista segue a regra de listagens: **busca primeiro e à esquerda**, depois filtros (abas por situação e tags
multisseleção) e as ações à direita; cabeçalhos ordenáveis (`aria-sort`), caixas de marcar próprias com ações em
lote (publicar, despublicar, excluir), paginação do servidor com "x–y de total" e itens por página. Com
`syncUrl`, busca, aba, tags, página, tamanho e ordem vão para a query string (`?tab=&q=&tags=&page=&size=&sort=&order=`).

O editor protege alterações não salvas (aviso do navegador ao fechar a aba e confirmação no botão
Voltar), valida com o mesmo schema do servidor, gera o slug do título enquanto o autor não o edita
e esconde o upload quando a API não tem `uploadCoverImage`.

### Editor do corpo: barra, emoji, imagens e seletores

O corpo continua sendo **Markdown** (o formato guardado não muda); a barra escreve a sintaxe sobre a
seleção: negrito, itálico, título (H2/H3), lista, lista numerada, citação, link, imagem e emoji.
Atalhos: `Ctrl/Cmd+B`, `Ctrl/Cmd+I`, `Ctrl/Cmd+K`. A prévia fica ao lado no desktop e em aba no celular.

- **Imagem no corpo**: o botão abre um painel com URL, descrição (alt) e, se o host definiu
  `uploadCoverImage`, "Enviar do aparelho" (no celular o sistema oferece câmera ou galeria). O arquivo
  sobe pela mesma API da capa (mesmos limites: JPG/PNG/WebP até 1 MB) e entra como `![alt](url)`.
- **Emoji**: painel com busca (nome em pt-BR ou en) e categorias, sem dependência.
- **Esconder a barra**: `<ContentWorkspace showFormattingToolbar={false} />` (ou no `PostEditor`).
- **Seletor de data e hora próprio** para "Agendar para": `renderDateTimeInput`.
  O valor é `YYYY-MM-DDTHH:mm` (hora local, 24h).

```tsx
<ContentWorkspace
  renderDateTimeInput={({ id, label, value, onChange }) => (
    <MyDateTimePicker id={id} label={label} value={value} onChange={onChange} />
  )}
/>
```

- **Seletor de arquivo** estilizado (botão + nome do arquivo): textos em `coverUpload`,
  `imageUploadFromDevice` e `fileNoneChosen` (`messages`), não os do navegador.
- Headless: `toggleWrap`, `toggleLinePrefix`, `insertLink`, `insertImage`, `insertText` e `MarkdownEditor`.

## Site público

```tsx
import { ContentProvider, PostListPage, PostPage, buildPostMeta, type ContentPublicApi } from '@adatechnology/content-ui'

const publicApi: ContentPublicApi = {
  listPublishedPosts: (params) => fetchJson('/v1/content/public/posts', params),
  getPublishedPost: (slug) => fetchJson(`/v1/content/public/posts/${slug}`).then((r) => r.data),
  listTags: () => fetchJson('/v1/content/public/tags').then((r) => r.data),                 // opcional
}

<ContentProvider publicApi={publicApi} renderLink={({ href, ...props }) => <Link to={href} {...props} />}>
  <PostListPage
    page={page}
    tag={tag}
    title="Novidades"
    getPostHref={(slug) => `/blog/${slug}`}
    getListHref={({ page, tag }) => `/blog?page=${page}${tag ? `&tag=${encodeURIComponent(tag)}` : ''}`}
  />
  <PostPage slug={slug} getTagHref={(tag) => `/blog?tag=${tag}`} onLoaded={(post) => setHead(buildPostMeta(post, { url }))} />
</ContentProvider>
```

| Componente | Props |
|---|---|
| `PostListPage` | `page?`, `tag?`, `pageSize?`, `getPostHref(slug)`, `getListHref({ page, tag? })`, `title?` |
| `PostPage` | `slug`, `shareUrl?`, `shareNetworks?`, `getTagHref?`, `onLoaded?(post)`, `renderNotFound?()` |
| `PostCard` | `post`, `href`, `headingLevel?` |
| `PostShareBar` | `url`, `title`, `text?`, `networks?` (`whatsapp`, `facebook`, `x`, `linkedin`, `telegram`), `withUtm?` (padrão `true`), `onShare?(rede \| 'copy' \| 'native')`. Usa-se sozinho em artigo próprio do app; `ShareButtons` é alias antigo |
| `MarkdownContent` | `markdown`, `headingLevelOffset?` |

O corpo é renderizado do AST do `content-contracts` direto em elementos React — **sem
`dangerouslySetInnerHTML`**. Compartilhar usa só URLs das redes (nenhum script de terceiro), mais
"Copiar link" e o Web Share nativo quando o navegador tem.

## Posts dos hóspedes

### "Minhas histórias" (área do hóspede)

Porta própria, separada das do painel e do site: o host implementa `CommunityContentProvider` sobre
`/community/posts` com a sessão do hóspede e injeta em `communityApi`.

```tsx
<ContentProvider communityApi={{ ...ports, defaultDisplayName: 'Maria S.' }}>
  <CommunityStoriesPage />
</ContentProvider>
```

- Porta: `listOwnPosts`, `getOwnPost`, `createPost`, `updatePost`, `submitPost({ id, termsAccepted })`,
  `deletePost`, `uploadImage(file)`; opcionais `getLimits()` (`maxImagesPerPost`, `dailyLimit`) e `defaultDisplayName`.
- "Enviar" só habilita com o aceite dos termos; a API também recusa (422). Erros por `code`
  (`COMMUNITY_AUTHOR_NOT_ELIGIBLE`, `DAILY_LIMIT` com `retryAfterSeconds`, `TOO_MANY_IMAGES` com `max`…), lidos de
  `error.code`/`statusCode` e de `error.publicDetails`. Esconder a aba para conta não elegível é do host.

### Moderação no painel

Métodos opcionais de `ContentAdminApi`; sem `approvePost` o painel é exatamente o de antes.

| Método                                                                             | Liga                                                                            |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `approvePost`, `rejectPost({ id, note })`, `unpublishCommunityPost({ id, note? })` | filtro de origem, aba "Aguardando aprovação", revisão do post (somente leitura) |
| `moderatePosts({ action, ids, note? })`                                            | lote com resumo por item ("3 aprovados, 1 falhou: motivo")                      |
| `getSettings` / `updateSettings`                                                   | painel "Posts dos hóspedes" (modo, limite diário 1..50, fotos por post 1..30)   |
| `listReports` / `resolveReport`                                                    | lista de denúncias (abertas/resolvidas)                                         |

`listPosts` recebe `origin` (`all` por padrão nesta tela). Para o contador no menu do host:
`usePendingReviewCount()` (ou `countPosts().pendingReview`). A aba "Aguardando aprovação" lista posts novos em
análise; edições de posts já publicados aparecem com o selo "Edição pendente" em "Dos hóspedes".

## Tema

Sem cor própria: sobrescreva as variáveis no escopo do host.

```css
:root {
  --adc-accent: #0f766e;
  --adc-surface: #ffffff;
  --adc-text: #0f172a;
  --adc-muted: #64748b;
  --adc-border: #e2e8f0;
  --adc-radius-base: 12px;
  --adc-font-title: 'Space Grotesk', system-ui;
}
```

Responsivo a partir de 375px (uma coluna; 2 em 640px; 3 e editor lado a lado em 1024px), áreas de
toque de 44px, `prefers-reduced-motion` respeitado.

## Textos

`pt-BR` (padrão) e `en`. `messages` sobrescreve chaves pontuais. Camada headless: `usePostEditor`,
`usePostList`, `useUnsavedChangesGuard`, mais os utilitários puros (`buildShareLinks`,
`buildPostMeta`, `draftToInput`, `validateDraft`, `buildPageItems`).

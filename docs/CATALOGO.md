# Catálogo de capacidades do SDK

Este arquivo lista o que cada pacote de `packages/backend`, `packages/frontend` e `packages/mcp` entrega a quem consome. **Leia antes de escrever código num app**: simulador de conversa, motor de fluxos, editor de modelos de e-mail e tela de equipe já existem aqui, e reescrevê-los à mão cria uma segunda cópia que diverge.

> **Regra de manutenção:** todo PR que cria um pacote ou uma capacidade nova atualiza a entrada correspondente neste arquivo, no mesmo PR (ver `CLAUDE.md`).
>
> Levantado em 2026-11-25 a partir dos `package.json`, dos `src/index.ts` e dos READMEs. Versões mudam a cada release: a fonte de verdade é o `package.json` de cada pacote. A coluna "Usado por" vem das dependências declaradas nos `package.json` dos repositórios irmãos em `~/Documents/personal` (até 4 níveis de profundidade, sem worktrees): uso só por import transitivo ou em pasta mais funda não aparece. "Não verificado" marca o que foi inferido do código sem README ou sem execução.

## Antes de escrever código num app, procure aqui

Organizado por necessidade. Se a necessidade está na lista, use o pacote: não reimplemente.

### Atendimento por WhatsApp (Meta oficial)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`meta-whatsapp-module`](#adatechnologymeta-whatsapp-module) | webhook assinado e idempotente, sessões, mensagens, takeover humano, SSE, mídia e transcrição | `createMetaWhatsAppModule` |
| [`meta-whatsapp-provider`](#adatechnologymeta-whatsapp-provider) | enviar texto, mídia, botões e templates pela Cloud API | `createWhatsAppProvider` |
| [`conversations-ui`](#adatechnologyconversations-ui) | inbox, conversa no desenho do WhatsApp, respostas rápidas, templates, documentos | `ConversationsWorkspace` |
| [`evolution-whatsapp-provider`](#adatechnologyevolution-whatsapp-provider) | alternativa gratuita e não oficial (risco de banimento) | `EvolutionWhatsAppChannel` |

### Robô / fluxo de conversa (não escreva um motor de fluxo à mão)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`meta-whatsapp-module`](#adatechnologymeta-whatsapp-module) | **motor de fluxos**: grafo com perguntas, menus, condições e ações; salto entre fluxos; handoff para humano; grafos salvos no banco | `FlowInterpreter` (`src/flows/FlowInterpreter.ts`), `FlowGraphRepository`, `SaveFlowGraphUseCase` |
| [`meta-whatsapp-contracts`](#adatechnologymeta-whatsapp-contracts) | formato do grafo (`FlowGraphData`, tipos de nó e de ação) compartilhado entre backend e editor | `flowGraphNodesSchema`, `FLOW_ACTION_KIND` |
| [`conversations-ui`](#adatechnologyconversations-ui) | **editor visual de fluxos** com prévia no desenho do WhatsApp e posições vivas das conversas | `FlowsWorkspace`, `FlowWhatsAppPreview` (subpath `./flows`) |

### Simular uma conversa sem a Meta (não escreva um simulador à mão)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`conversations-ui`](#adatechnologyconversations-ui) | **simulador de cliente**: painel com texto, botões, listas, áudio e mídia; sem segredo no navegador usando a ponte | `ConversationSimulatorPanel`, `createPreviewBridgeClient` (subpath `./preview`) |
| [`meta-whatsapp-contracts`](#adatechnologymeta-whatsapp-contracts) | builders de payload inbound que rodam no navegador e no servidor (a rota da ponte usa para montar o webhook) | `buildInboundTextPayload` e irmãos em `./testing` |
| [`meta-whatsapp-module`](#adatechnologymeta-whatsapp-module) | aceita mídia do simulador quando `features.previewMedia` está ligado (só ambiente de simulação) | `createMetaWhatsAppModule({ features: { previewMedia: true } })` |
| [`web-chat-widget`](#adatechnologyweb-chat-widget) | transporte do simulador para o chat web | `createWebChatSimulatorClient` (`./simulator`) |

### Painel de conversas da equipe

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`conversations-ui`](#adatechnologyconversations-ui) | lista, conversa, composer com áudio, janela de 24 h, anexos, notificação de espera | `ConversationsWorkspace`, `ConversationPane` |
| [`conversation-module`](#adatechnologyconversation-module) | núcleo multicanal (WhatsApp, e-mail e outros) com anexos e não atribuídas | `createConversationModule` |
| [`meta-whatsapp-module`](#adatechnologymeta-whatsapp-module) + [`conversations-ui`](#adatechnologyconversations-ui) | **respostas rápidas por empresa** (atalho `/` do composer e tela de cadastro): tabela, casos de uso, rotas e a porta do painel prontos | `createMetaWhatsAppQuickReplyRoutes`, `createMetaWhatsAppQuickRepliesClient` |

### Chat no site do cliente

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`web-chat-widget`](#adatechnologyweb-chat-widget) | widget como Web Component, sem React | `<ada-chat-widget>`, `registerAdaChatWidget` |

### Login e usuários da equipe

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`user-module`](#adatechnologyuser-module) | login local ou Keycloak, refresh, reset de senha, perfil, lista de equipe | `createUserModule`, `createUserRoutes` |
| [`login-lockout`](#adatechnologylogin-lockout) | bloqueio progressivo de login por tentativas (15, 30, 60 min...), inclusive de identificador que não existe | `createLoginLockout` |
| [`user-ui`](#adatechnologyuser-ui) | telas de login, recuperação, perfil e equipe | `UserWorkspace`, `TeamWorkspace` |
| [`keycloak-jwt`](#adatechnologykeycloak-jwt) | validar access token no backend Bun | `createKeycloakJwtVerifier` |
| [`cryptography`](#adatechnologycryptography) | emitir e validar token próprio com `kid` (EdDSA/Ed25519, ML-DSA pós-quântico em piloto; HS256 só na migração), chave local e JWKS do Keycloak juntas | `createCryptography`, `createTokenSigner`, `createTokenVerifier`, `createSecrets`, `createPasswords` |
| [`keycloak-admin`](#adatechnologykeycloak-admin) | gerenciar usuários do realm por service account | `createKeycloakAdminClient` |
| [`identity-reconciliation`](#adatechnologyidentity-reconciliation) | casar usuários do produto com o realm | `reconcileIdentities` |

### Cadastro de clientes

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`customer-module`](#adatechnologycustomer-module) | clientes com campos customizados, endereços, documento e telefone | `createCustomerModule` |
| [`customers-ui`](#adatechnologycustomers-ui) | lista, ficha e configuração de campos | `CustomerList`, `CustomerDetail` |
| [`document-intake`](#adatechnologydocument-intake) | CPF/CNPJ (inclusive alfanumérico): detectar, validar, formatar, máscara progressiva, exibição mascarada; normalizar nome de pessoa | `isValidBrazilianDocument`, `maskBrazilianDocumentInput`, `normalizePersonName` |
| [`customers-ui`](#adatechnologycustomers-ui) | campo único de CPF ou CNPJ com máscara progressiva | `BrazilianDocumentInput` |

### Catálogo, cardápio e produtos

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`catalog-module`](#adatechnologycatalog-module) | produtos, seções, estoque atômico, importação em lote, busca por foto, publicação opcional na Meta | `createCatalogModule`, `createCatalogRoutes` |
| [`products-ui`](#adatechnologyproducts-ui) | gestão de produtos e catálogos com envio de imagem e recorte de fundo; API pronta para o `catalog-module` | `ProductsWorkspace` (opt-in `listing`), `createCatalogModuleProductsApi` |
| [`product-vision-provider`](#adatechnologyproduct-vision-provider) | identificar produto por foto (código de barras e CLIP) | `createVisionChain` |
| [`catalog-image-storage-provider`](#adatechnologycatalog-image-storage-provider) | imagens de produto em bucket S3 | `createS3ProductImageStorage` |
| [`meta-catalog-provider`](#adatechnologymeta-catalog-provider) | catálogo da Meta Commerce | `MetaCatalogProvider` |
| [`recommendation-module`](#adatechnologyrecommendation-module) | itens patrocinados ou curados, campanhas e métricas | `createRecommendationModule` |

### Blog, novidades e conteúdo

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`content-module`](#adatechnologycontent-module) | posts em Markdown com slug, capa, tags, SEO, rascunho, agendamento e arquivo; rotas de painel e públicas; RSS, Atom e sitemap | `createContentModule`, `createContentRoutes` |
| [`content-ui`](#adatechnologycontent-ui) | painel (lista e editor com prévia ao vivo) e site público (lista, página do post, compartilhar) | `ContentWorkspace`, `PostListPage`, `PostPage` |
| [`content-contracts`](#adatechnologycontent-contracts) | Markdown seguro (servidor e navegador), slug, tempo de leitura, feed e sitemap sem o módulo | `renderMarkdownToHtml`, `parseMarkdown`, `buildRssFeed` |

### Preço convertido para a moeda do visitante (não busque cotação à mão)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`exchange-rates-module`](#adatechnologyexchange-rates-module) | cotação do Banco Central (PTAX, reserva Frankfurter), cache no Postgres, atualização diária com trava, cotação velha escondida, rota pública | `createExchangeRatesModule` |
| [`exchange-rates-contracts`](#adatechnologyexchange-rates-contracts) | idioma → moeda configurável, `≈ US$ 395` em `Intl` e os dados do tooltip "é uma conversão" | `buildApproximateAmount`, `currencyForLocale` |

### Página de links (bio do Instagram, estilo "link na bio")

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`link-hub-module`](#adatechnologylink-hub-module) | links com ícone, ordem, liga/desliga, destaque e textos por idioma; lista pública no idioma do visitante; contagem de cliques (total e 30 dias, sem dado do visitante) | `createLinkHubModule`, `createLinkHubRoutes` |
| [`link-hub-ui`](#adatechnologylink-hub-ui) | página pública (logos oficiais, rastreio por `sendBeacon`) e editor do painel (arrastar, ligar, ícone, traduções, cliques, prévia no celular) | `LinkHubPage`, `LinkHubWorkspace`, `createLinkHubFetchApi` |
| [`link-hub-contracts`](#adatechnologylink-hub-contracts) | tipos, schemas, regra de URL segura e tradução com fallback | `isSafeLinkUrl`, `localizeLink` |

### Cupons, promoções e captação de contatos (não escreva cupom à mão)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`coupon-module`](#adatechnologycoupon-module) | campanhas com desconto percentual ou fixo, código fixo, por lead ou em lote, automática; validar, resgatar e liberar idempotente pelo pedido; captação com dedupe; relatórios e exportação CSV/XLSX | `createCouponModule`, `createCouponRoutes` |
| [`coupons-ui`](#adatechnologycoupons-ui) | painel inteiro (lista, editor, códigos, contatos, usos, relatório) e peças do site (campo de cupom, captação, banner) | `CampaignsWorkspace`, `CouponField`, `LeadCaptureDialog`, `CampaignBanner` |
| [`coupon-contracts`](#adatechnologycoupon-contracts) | avaliador puro do desconto (mesma regra no site e no servidor), contato canônico, CSV/XLSX sem dependência | `evaluateCampaign`, `buildCsv`, `buildXlsx` |

### Ficha técnica, custo de prato, preparo e lista de compras (não calcule custo à mão)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`recipe-module`](#adatechnologyrecipe-module) | insumos com custo exato, ficha por produto (conversão de unidade, rendimento, tempo e modo de preparo), custo por porção e margem, lista de compras com estoque opcional, exportação CSV/XLSX | `createRecipeModule`, `createRecipeRoutes` |
| [`recipes-ui`](#adatechnologyrecipes-ui) | lista de insumos completa, editor da ficha dentro do produto com custo ao vivo, resumo de custo e margem, tela de lista de compras | `IngredientsWorkspace`, `RecipeEditor`, `ShoppingListWorkspace` |
| [`recipe-contracts`](#adatechnologyrecipe-contracts) | aritmética decimal exata, conversão de unidade, custo e necessidade de insumos puros (a mesma regra no navegador, no servidor e na baixa de estoque) | `calculateRecipeCost`, `calculateIngredientNeedsExact`, `buildShoppingList` |

### Estoque de insumos: saldo, mínimo, lotes e validade, baixa por pedido, inventário, perdas, fornecedores (opcional por empresa)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`stock-module`](#adatechnologystock-module) | saldo por insumo com mínimo e aviso, lotes com validade e varredura diária, movimentos com motivo e autor, baixa por pedido pela ficha (idempotente por linha, FEFO), inventário; **perdas por categoria e relatório em dinheiro, baixa de lote vencido (manual ou no job), fornecedores, preferidos por insumo e último preço pago**; ligado por empresa; é o `StockLevelPort` do `recipe-module` | `createStockModule`, `createStockRoutes` |
| [`stock-ui`](#adatechnologystock-ui) | painel do estoque do insumo (no slot da lista de insumos), saldos com filtro, inventário, **relatório de perdas com tendência, baixa de vencido, fornecedores** | `IngredientStockButton`, `StockLevelsWorkspace`, `InventoryWorkspace`, `LossReportWorkspace`, `SuppliersWorkspace` |
| [`stock-contracts`](#adatechnologystock-contracts) | tipos, schemas, categorias de perda e o plano FEFO puro | `planFefoConsumption`, `deductOrderSchema`, `LOSS_CATEGORY`, `lossReportQuerySchema` |
| [`stock-mcp`](#adatechnologystock-mcp) | o Claude consulta o estoque (abaixo do mínimo, vencendo, perdas, últimos preços) e registra perda ou baixa vencido | binário do pacote |

Necessidade → pacote: "quanto perdi e com o quê" → `getLossReport` / `LossReportWorkspace`; "baixar o que venceu" →
`writeOffExpiredBatches` (ou `autoWriteOffExpired` no job); "de quem comprei e por quanto" → `listLastPurchases` e os
preferidos do insumo; sugestão de compra e pedido ao fornecedor → `purchase-module` (com Compras ligado, os
fornecedores vêm de lá pela porta `supplierDirectory` e o saldo mostra o que está a caminho pela porta `incoming`).

### Compras: fornecedores, pedido de compra, aprovação, chegada parcial com NF-e, sugestão (opcional e independente)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`purchase-module`](#adatechnologypurchase-module) | fornecedores (condição 30/60/90, prazo, pedido mínimo, WhatsApp), catálogo do fornecedor com conversão de embalagem e histórico de preço, pedido com número, previsão e **aprovação acima de valor**, envio por WhatsApp/e-mail/copiar, **chegada parcial** com lote, validade, rateio de frete, custo de chegada, divergência, **XML da NF-e**, sugestão por fornecedor, atrasos, relatórios; funciona sozinho e pluga estoque, contas a pagar, ficha técnica e WhatsApp por portas opcionais | `createPurchaseModule`, `createPurchaseRoutes` |
| [`purchase-ui`](#adatechnologypurchase-ui) | lista e painel do pedido, envio, conferência de chegada com importação do XML, sugestão, fornecedores, relatórios | `PurchaseOrdersWorkspace`, `ReceiveOrderForm`, `PurchaseSuggestionWorkspace` |
| [`purchase-contracts`](#adatechnologypurchase-contracts) | tipos, schemas, portas e regras puras (situação do pedido, rateio, custo médio, sugestão, parcelas, texto do pedido, leitura da NF-e) | `allowedActions`, `buildSuggestion`, `parseNfeXml`, `buildOrderMessage` |

Necessidade → pacote: "pedido ao fornecedor e o que ainda vai chegar" → `purchase-module` (`insights.incoming`, e com o
`stock-module` 0.3 a coluna "a caminho" no saldo); "a compra já entra no estoque" → porta `stock` → `receiveBatch` com
`sourceKey`; "a compra já vira conta a pagar com parcelas" → porta `payables` → `expense-module` 0.2 (`installments` +
`sourceRef`); "custo do prato com o último preço" → hook `onReceiptPosted` → custo do insumo no `recipe-module`;
"ler a nota do fornecedor" → `nfe.preview` / `parseNfeXml`; "o que comprar agora" → `suggestion` (porta `demand`).
Não escreva pedido de compra, rateio de frete nem leitor de NF-e à mão.

### Notificações e modelos de mensagem/e-mail

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`notification-module`](#adatechnologynotification-module) | envio multicanal; **modelos versionados com restaurar padrão**; preferências; supressão | `createNotificationModule` |
| [`notification-ui`](#adatechnologynotification-ui) | sino, inbox, preferências e **editor de modelos com prévia** | `NotificationBell`, `NotificationSettingsWorkspace` |
| [`email-provider`](#adatechnologyemail-provider) | SMTP, Resend ou SES, com bounce e complaint | `createEmailProvider` |
| [`push-provider`](#adatechnologypush-provider) | Expo, FCM e Web Push | `createPushProvider` |
| [`notification-client`](#adatechnologynotification-client) | cliente HTTP, SSE e registro de dispositivo para web e mobile | `createNotificationClient` |

### Timers duráveis (expirar, cobrar depois, avisar depois)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`job-queue-module`](#adatechnologyjob-queue-module) | "daqui a 2 h expire o pré-agendamento", "cancele se a reserva for cancelada": timer durável em Postgres, idempotente, atômico com a transação do host, com retry, status visível e reprocesso manual | `createJobQueueModule` |
| [`job-queue-contracts`](#adatechnologyjob-queue-contracts) | tipos, porta `JobQueuePort`, `PermanentJobError` | `JobQueuePort`, `PermanentJobError` |

Necessidade → pacote: "expirar reserva/pedido depois de N horas", "cobrar o saldo na véspera", "mensagem de pós-venda
no dia seguinte", "cancelar o timer quando o domínio muda" → `job-queue-module`. Não escreva `setTimeout`, cron por
minuto nem tabela de agendamento à mão.

### Feriados e dias úteis (não escreva tabela de feriado nem a Páscoa à mão)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`holidays`](#adatechnologyholidays) | feriados nacionais (com Carnaval, Sexta-feira Santa e Corpus Christi calculados pela Páscoa), dia útil, "N dias úteis antes/depois", emendas de feriado; feriado estadual/municipal entra pelo host | `createHolidayCalendar`, `listNationalHolidays` |

Necessidade → pacote: "saldo vence 7 dias úteis antes da entrada", "preço de feriado", "sugerir feriado prolongado",
"a data cai em dia útil?" → `holidays`. Não copie tabela de feriado nem o algoritmo da Páscoa para o app.

### Conteúdo: blog, novidades e notícias

### @adatechnology/content-contracts
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0` pelo changeset) · `packages/backend/content-contracts`
- **Para quê:** Contratos do trio de conteúdo: post, schemas, erros, portas, e os utilitários puros que servidor e navegador compartilham.
- **O que você ganha:**
  - Markdown → AST fechado (sem nó de HTML cru) e → HTML escapado: `parseMarkdown`, `renderMarkdownToHtml`, `markdownToPlainText`; links só `http(s)`/`mailto`/`tel`/relativo com `rel="noopener noreferrer"`, imagem só `http(s)`/relativo
  - `slugify`, `isValidSlug`, `normalizeTags`, `estimateReadingTimeMinutes`, `buildExcerpt`
  - `buildRssFeed`, `buildAtomFeed`, `buildSitemapXml`, `buildPostUrl` (funções puras, servem site estático)
  - `COMMUNITY_LINK_REL` (`noopener noreferrer nofollow ugc`) e `isProtocolRelativeUrl` para texto de hóspede; `approvePostSchema` e `expectedUpdatedAt` na moderação
  - Portas `ContentImageStoragePort` (mesma forma do `ProductImageStoragePort`), `ClockPort`, `LoggerPort`; gancho `onPostChanged`
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico (Bun, Node, navegador).
- **Usado por:** nenhum ainda.

### @adatechnology/content-module
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/backend/content-module` · subpaths: `./http/fetch`, `./http/uws`, `./openapi`
- **Para quê:** Blog, novidades e notícias com banco: posts com slug único por empresa, Markdown, capa, tags, SEO, rascunho/agendado/publicado/arquivado.
- **O que você ganha:**
  - Use-cases: criar, editar, arquivar (o "excluir"), publicar agora ou agendar (`publishedAt` futuro fica público no instante, sem cron), despublicar, listar no painel (status/tag/busca, paginado), ler público por slug, listar publicados por tag, listar tags, upload de capa
  - Rotas por `createContentRoutes`: painel com escopo `content:admin` (configurável em `adminScopes`) e `/public/*` sem identidade, empresa resolvida pela porta `PublicCompanyResolverPort`; respostas públicas com `Cache-Control`
  - RSS (`/public/feed.xml`), Atom (`/public/atom.xml`) e entradas de sitemap (`/public/sitemap-entries`) quando há `config.feed`
  - Capacidade por ausência: sem `imageStorage` não há upload; sem `config.feed` não há feed; sem resolver público não há rota pública
  - `createInMemoryPostStore` para teste do host
  - Agendamento que de fato publica: `publishDue({ now })` idempotente e seguro com várias instâncias (`FOR UPDATE SKIP LOCKED`) e `startContentScheduler`; modelos de post, republicar com nova data mantendo o endereço (SEO), recorrência semanal/mensal a partir de modelo, contagem por aba
  - Posts da comunidade (hóspede escreve, equipe modera): rotas `/community/*`, moderação, denúncias e `CONTENT_RATE_LIMITED_OPERATIONS` para o limite de taxa do app; só com `providers.communityAuthor`
  - Comunidade, regras de segurança: gravação condicional (status + `updatedAt`; conflito é 409 `CONTENT_POST_STATE_CHANGED`), `expectedUpdatedAt` opcional em aprovar/recusar (unitário e lote), arquivar post de hóspede pelo painel geral segue o caminho da moderação, listar/ler/excluir o próprio post só exige sessão (não elegibilidade), `GET /community/settings` (moderação e limites, para o aviso de publicação), teto de fotos em 24 h sob trava, `termsVersion` (padrão `'2'`, coluna `terms_version`, migration 0003) entregue no hook `onCommunityPostSubmitted`; sitemap lista as duas origens
  - Contagem por origem: `GET /posts/counts?origin=staff|community|all` e `countPosts.execute({ companyId, origin? })` (padrão `staff`; `all` soma as duas); denúncias listadas com `post: { id, title, slug }` (join único); 429 do limite diário com `Retry-After` (via `publicHeaders` do erro de domínio, tratado pelo `module-http`)
  - Endereço `<base>/<shortId>-<slug>` com slug automático curto (sem palavras de ligação), histórico de slug para redirecionar link antigo, rótulos de tag
- **Entradas:** `createContentModule` em `src/ContentModule.ts`; `createContentRoutes`; `runContentMigrations`; `contentOpenApiPaths` em `./openapi`
- **Precisa de:** PostgreSQL (Drizzle). Capa por upload: um storage S3 (ex.: `catalog-image-storage-provider`, que tem a mesma forma de porta). Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <1`; schema `content`; journal `content_migrations` no formato clássico (`meta/_journal.json`).
- **Usado por:** nenhum ainda.

### @adatechnology/content-ui
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/frontend/content-ui` · subpath: `./styles.css`
- **Para quê:** Telas de blog/novidades com API injetada: painel e site público.
- **O que você ganha:**
  - Painel: `ContentWorkspace` (tela composta), `PostList` (filtros, selos de status ícone+palavra+cor, paginação), `PostEditor` (título, slug, resumo, corpo com barra de formatação — negrito, itálico, títulos, listas, citação, link, imagem (URL ou envio pela API de capa) e emoji, atalhos Ctrl/Cmd+B/I/K — guardando Markdown, com prévia ao vivo; `showFormattingToolbar={false}` esconde a barra; capa por upload ou URL, tags, SEO, publicar/agendar/despublicar/arquivar, aviso de alteração não salva)
  - Público: `PostCard`, `PostListPage` (paginação e filtro de tag por link), `PostPage` (capa, data, tempo de leitura, corpo, compartilhar), `PostShareBar` (WhatsApp, Facebook, X, LinkedIn, Telegram por URL simples com UTM opcional, logos oficiais inline, copiar link com aviso, Web Share nativo, `onShare` para métrica; `ShareButtons` é alias antigo)
  - Corpo renderizado do AST em elementos React, sem `dangerouslySetInnerHTML`; `buildPostMeta` para o `<head>` do host; `renderLink` para o roteador do host
  - Pontos de customização: `renderDateTimeInput` (seletor de data e hora do host para agendar) e seletor de arquivo estilizado com textos nas mensagens (`coverUpload`, `fileNoneChosen`)
  - Tema por variáveis `--adc-*`; `pt-BR` e `en`; headless `usePostEditor`, `usePostList`, `useUnsavedChangesGuard`
  - Histórias dos hóspedes: aviso visível de que texto e fotos ficam públicos (e quando aparecem: `CommunityLimits.moderation`), termos com a publicidade como primeiro item, editor que continua da edição pendente ou recusada, `MarkdownContent` com `linkRel`/`COMMUNITY_MARKDOWN_PROPS` (`nofollow ugc`, sem link `//host`), visualizador de fotos com teclado no `document` e foco devolvido ao botão clicado, abas de origem como `<nav>` com `aria-current`
  - Painel: `countPosts({ origin })` acompanha o filtro de origem (o número da aba bate com a lista; "Aguardando aprovação" mantém a origem escolhida), avisos (toast) ao aprovar/recusar/despublicar/arquivar e resolver denúncia, falha em lote lista os posts pelo título, denúncias com título do post (link por `getPostAdminHref`) e "Abrir no site" (`getPostSiteHref`), alvos de toque de 44 px em tela de toque
  - Slot opt-in `renderExport({ total, page, pageSize, pageCount, filters })` em `ContentWorkspace`/`PostList`: o host põe o botão de exportar planilha na barra da lista
- **Entradas:** `src/index.ts`
- **Precisa de:** API compatível com `content-module` (interfaces `ContentAdminApi`, `ContentPublicApi`). Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** nenhum ainda.

### Página de links

### @adatechnology/link-hub-contracts
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0` pelo changeset) · `packages/backend/link-hub-contracts`
- **Para quê:** Contratos do trio da página de links: link, ícones, schemas, erros e utilitários puros que servidor e navegador compartilham.
- **O que você ganha:**
  - `LINK_ICON` (marcas: WhatsApp, Instagram, Facebook, TikTok, YouTube, X, Airbnb, Booking.com, Google Maps, Tripadvisor; genéricos: site, agenda, hospedagem, restaurante, cardápio, eventos, mapa, telefone, e-mail, mensagem, avaliação, presente, ingresso, fotos, novidades, link)
  - `isSafeLinkUrl` (só `http(s)`, `mailto:`, `tel:` ou caminho do site `/…`; recusa `javascript:`, `data:` e `//`), `isExternalLinkUrl`
  - `localizeLink` (idioma exato → mesma língua → texto base; tradução vazia cai no base)
  - Schemas `createLinkSchema`, `updateLinkSchema`, `reorderLinksSchema`, `publicLinksQuerySchema`; erros `LinkNotFoundError` (404 também para link de outra empresa), `LinkLimitReachedError`, `InvalidLinkOrderError`
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico (Bun, Node, navegador).
- **Usado por:** nenhum ainda.

### @adatechnology/link-hub-module
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/backend/link-hub-module` · subpaths: `./http/fetch`, `./http/uws`, `./openapi`
- **Para quê:** Página de links (bio do Instagram) com banco: os botões, a ordem e os cliques de cada empresa.
- **O que você ganha:**
  - Use-cases: listar (com cliques no total e nos últimos 30 dias), criar (vai para o fim), editar, excluir, reordenar (a lista precisa ter todos os links, cada um uma vez), lista pública (só ligados, no idioma de `?lang=`), contar clique (só link ligado)
  - Rotas por `createLinkHubRoutes`: painel com escopo `link-hub:admin` (configurável em `adminScopes`) e `/public/links`, `/public/links/:id/clicks` sem identidade, empresa resolvida pela porta `PublicCompanyResolverPort`; resposta pública com `Cache-Control: no-cache` (link desligado sai da página na hora)
  - Clique guarda só contador por link e por dia (UTC): nenhum IP, agente ou dado do visitante
  - Limite de links por empresa (`maxLinks`, padrão 50); `createInMemoryLinkStore` para teste do host
- **Entradas:** `createLinkHubModule` em `src/LinkHubModule.ts`; `createLinkHubRoutes`; `runLinkHubMigrations`; `linkHubOpenApiPaths` em `./openapi`
- **Precisa de:** PostgreSQL (Drizzle). Peers: `drizzle-orm`. O host aplica rate limit na rota de clique, como em qualquer rota pública.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <1`; schema `link_hub`; journal `link_hub_migrations` no formato clássico (`meta/_journal.json`).
- **Usado por:** nenhum ainda.

### @adatechnology/link-hub-ui
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/frontend/link-hub-ui` · subpath: `./styles.css`
- **Para quê:** Telas da página de links com API injetada: a página pública e o editor do painel.
- **O que você ganha:**
  - Público: `LinkHubPage` (coluna única, celular primeiro, botão em destaque, vazio no idioma), `LinkHubHeader` (logo, nome, frase e espaço para botões de tema/idioma), `LinkHubButton`; logos oficiais (Simple Icons, CC0) em selo com a cor da marca; link externo abre em nova aba com `noopener`; caminho do site pelo roteador do host (`renderLink`)
  - Painel: `LinkHubWorkspace` (arrastar e soltar, subir/descer pelo teclado, interruptor liga/desliga, editar, excluir com confirmação, cliques total e 30 dias, aviso de sucesso/erro, prévia no celular com `previewHeader`), `LinkEditorDialog` (texto, linha de apoio, endereço validado, seletor de ícone em grade, destaque, traduções por idioma em seção expansível), `useLinkHubAdmin`
  - `createLinkHubFetchApi({ baseUrl, getAccessToken })`: cliente das rotas do módulo; clique por `navigator.sendBeacon` com `fetch keepalive` de reserva
  - Sem controle nativo (interruptor, seletor de ícone e janela próprios); tema por variáveis `--alh-*`; rótulos públicos em pt-BR, en, es e zh-CN, do painel em pt-BR e en
- **Entradas:** `src/index.ts`, `styles.css`
- **Precisa de:** API compatível com `link-hub-module` (interfaces `LinkHubAdminApi`, `LinkHubPublicApi`). Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** nenhum ainda.

### Preço convertido

### @adatechnology/exchange-rates-contracts
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0` pelo changeset) · `packages/backend/exchange-rates-contracts`
- **Para quê:** Contratos e funções puras para mostrar o preço também na moeda do visitante, sem cobrar nela.
- **O que você ganha:**
  - `ExchangeRate` (`rate` = unidades da base que compram 1 unidade da moeda), `ExchangeRateProviderPort`, `exchangeRatesSnapshotSchema` / `exchangeRatesResponseSchema`
  - `LocaleCurrencyMap`, `currencyForLocale`, `currenciesOf` (idioma da base não ganha moeda extra)
  - `buildApproximateAmount` (unidades inteiras por `Intl` e dados do tooltip: 1 unidade, taxa na base, data, fonte), `isRateStale`, `convertFromBase`
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma (zod).
- **Compatibilidade:** Isomórfico (Bun, Node, navegador).
- **Usado por:** nenhum ainda.

### @adatechnology/exchange-rates-module
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/backend/exchange-rates-module`
- **Para quê:** Cotações atualizadas para exibir preços convertidos.
- **O que você ganha:**
  - Provedores: Banco Central PTAX (taxa de venda, janela de 7 dias) com Frankfurter (BCE) de reserva; respostas validadas por zod; `createFakeRateProvider` para teste
  - Cache em Postgres (schema `exchange_rates`), atualização diária com `pg_try_advisory_xact_lock` (`ExchangeRatesRefreshJob`), serve a última conhecida se falhar e esconde depois de 3 dias
  - Rota pública `createExchangeRatesRoutes` (`{ data: { base, rates } }`, `Cache-Control` 1 h)
- **Entradas:** `createExchangeRatesModule` em `src/ExchangeRatesModule.ts`; `runExchangeRatesMigrations`
- **Precisa de:** PostgreSQL (Drizzle). Peers: `drizzle-orm`. O host aplica rate limit por IP na rota.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <2`; schema `exchange_rates`; journal `exchange_rates_migrations` no formato clássico.
- **Usado por:** nenhum ainda.

## Agenda e reservas

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`scheduling-module`](#adatechnologyscheduling-module) | recursos, serviços, disponibilidade, reservas sem sobreposição, lembretes | `createSchedulingModule` |
| [`scheduling-ui`](#adatechnologyscheduling-ui) | agenda e administração | `SchedulingWorkspace` |
| [`resource-timeline-ui`](#adatechnologyresource-timeline-ui) | grade recursos x dias com barras de reserva e bloqueio (faixas, marcadores, contagem regressiva, mês/semana, lista por dia no celular) | `ResourceTimeline` |
| [`web-booking-widget`](#adatechnologyweb-booking-widget) | reserva em página externa | `<ada-booking-widget>` |
| [`google-calendar-provider`](#adatechnologygoogle-calendar-provider) | sincronizar com Google Agenda | `createGoogleCalendarProvider` |
| [`beds24-channel-provider`](#adatechnologybeds24-channel-provider) | portais (Booking.com, Airbnb, Expedia, Decolar) pela Beds24: disponibilidade, diária e restrições saem, reservas entram por webhook e reconciliação | `createBeds24ChannelProvider` (porta `ChannelSyncPort` do `scheduling-contracts`) |
| [`channel-sync-module`](#adatechnologychannel-sync-module) | estadias do produto → diária, estadia mín./máx., sem entrada/saída e fechado, com as divergências de preço | `buildChannelInventory`, `planBookingSync`, `nextPushWindow` |

Necessidade → pacote: "vender os quartos no Booking.com, Airbnb, Expedia e Decolar", "reserva do portal entra na agenda" → `beds24-channel-provider` atrás do `ChannelSyncPort`. Não fale com a API dos portais nem escreva iCal à mão; a regra de preço do produto (pacote → diária) fica no app.

### Calendários

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`google-calendar-provider`](#adatechnologygoogle-calendar-provider) | Google Calendar API v3 | `createGoogleCalendarProvider` |
| [`microsoft-calendar-provider`](#adatechnologymicrosoft-calendar-provider) | Microsoft Graph | `createMicrosoftCalendarProvider` |
| [`caldav-calendar-provider`](#adatechnologycaldav-calendar-provider) | iCloud e CalDAV genérico | `createCaldavCalendarProvider` |

### Upload e armazenamento

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`object-storage-provider`](#adatechnologyobject-storage-provider) | S3-compatível com URL assinada de upload e download | `createObjectStorageProvider` |
| [`conversation-module`](#adatechnologyconversation-module) | anexos de conversa com validação de tipo e tamanho | `RequestAttachmentUploadUseCase` |
| [`image-cutout`](#adatechnologyimage-cutout) | recorte de fundo de imagem no navegador | `removeBackground` |
| [`image-editor-ui`](#adatechnologyimage-editor-ui) | editar foto: recorte por formato, girar, espelhar, zoom, brilho/contraste, ponto de foco e texto alternativo | `ImageEditor` |
| [`site-preview-ui`](#adatechnologysite-preview-ui) | **prévia ao vivo do site no painel**: iframe em escala (Computador/Tablet/Celular, zoom, mão, expandir), rola até a seção em edição e a destaca, guarda a rolagem entre recargas | `SitePreview`, `useSitePreviewChannel`, `createPreviewGuest` (subpath `./guest`) |
| [`secret-envelope`](#adatechnologysecret-envelope) | cifrar segredo antes de gravar | `createSecretEnvelopeProvider` |
| [`cryptography`](#adatechnologycryptography) | reler segredo gravado no formato antigo (`infraSecretCipher`, `SecretCipher`) e regravar no envelope | `createSecrets().openLegacy` + `seal` |
| [`cryptography`](#adatechnologycryptography) | guardar e conferir senha (argon2id) com rehash no login | `createPasswords` |

### Voz: transcrição e moderação

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`audio-transcription-provider`](#adatechnologyaudio-transcription-provider) | áudio em texto (Groq ou whisper.cpp local) | `createGroqTranscriber`, `createTranscriberChain` |
| [`text-moderation`](#adatechnologytext-moderation) | marcar linguagem ofensiva em pt-BR | `createTextModerator` |

### Log e observabilidade

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`logger`](#adatechnologylogger) | log JSON com contexto e redação de campos sensíveis (Bun/Node) | `createLogger`, `redact` |
| [`nestjs-logger`](#adatechnologynestjs-logger) | o mesmo para NestJS | `LoggerModule.forRoot` |
| [`logger-client`](#adatechnologylogger-client) | rastreio de requisição no cliente | `initTraceContext` |
| [`http-client`](#adatechnologyhttp-client) | fetch com retry e cabeçalhos de rastreio | `createHttpClient` |

### Nota fiscal

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`fiscal-provider`](#adatechnologyfiscal-provider) | NFC-e, NF-e, NFS-e (ABRASF e Nacional), CT-e e SAT direto na SEFAZ/prefeitura/Sistema Nacional | `createFiscalProvider` |

### Pagamentos e assinaturas

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`payment-module`](#adatechnologypayment-module) | assinatura, checkout, webhook idempotente; **cobrança avulsa** por referência do host (Pix, link, boleto, balcão, caução), webhook na fila, estorno com aprovação; **cartões salvos** (token, bandeira, 4 últimos, padrão) | `createPaymentModule`, `createChargeModule`, `createSavedCardsModule` |
| [`payments-ui`](#adatechnologypayments-ui) | painel de cobranças (lista, detalhe, estornos com aprovação, balcão, avisos do provedor), cartão de quem paga (Pix, cartão, boleto) e conexão do provedor | `ChargesTable`, `ChargeDetail`, `PayerPaymentCard`, `ProviderConnectionForm` |
| [`mercadopago-payment-provider`](#adatechnologymercadopago-payment-provider) | Pix, link de cartão e estorno | `createMercadoPagoPaymentProvider` |
| [`asaas-payment-provider`](#adatechnologyasaas-payment-provider) | Pix, boleto, link de cartão com parcelas, cartão digitado no app, cartão salvo (token), estorno e caução | `createAsaasPaymentProvider` |
| [`stripe-payment-provider`](#adatechnologystripe-payment-provider) | cartão, **Apple Pay e Google Pay** no navegador (Payment Element, sem número de cartão no servidor), Pix, boleto, caução, estorno, taxa e líquido do pagamento | `createStripePaymentProvider` |
| [`hotmart-payment-provider`](#adatechnologyhotmart-payment-provider) | Hotmart (hottok) | `createHotmartPaymentProvider` |

### Delivery (iFood, 99Food, Open Delivery)

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`marketplace-contracts`](#adatechnologymarketplace-contracts) | porta comum e mapeamento de status | `MarketplaceProvider` |
| [`ifood-marketplace-provider`](#adatechnologyifood-marketplace-provider) | iFood | `IfoodMarketplaceProvider` |
| [`food99-marketplace-provider`](#adatechnologyfood99-marketplace-provider) | 99Food | `Food99MarketplaceProvider` |
| [`opendelivery-marketplace-provider`](#adatechnologyopendelivery-marketplace-provider) | padrão Open Delivery | `OpenDeliveryMarketplaceProvider` |

### Contas a pagar

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`expense-module`](#adatechnologyexpense-module) | contas fixas e variáveis, vencimentos, baixa, resumo; **0.2: parcelas livres na variável, `sourceRef` idempotente para conta lançada por outro módulo (Compras), hooks de baixa e reabertura** | `createExpenseModule` |
| [`expense-contracts`](#adatechnologyexpense-contracts) | regras puras, inclusive o fluxo de conversa para lançar conta | `conversation` em `src/` |
| [`expense-mcp`](#adatechnologyexpense-mcp) | o Claude consulta e lança contas | binário do pacote |
| [`stock-mcp`](#adatechnologystock-mcp) | o Claude consulta o estoque e registra perdas (mesmo desenho do `expense-mcp`) | binário do pacote |
| [`fiscal-provider-mcp`](#adatechnologyfiscal-provider-mcp) | o Claude pré-visualiza a DPS da NFS-e Nacional, valida CPF/CNPJ, explica erro e lista pré-requisitos, **offline e sem certificado** | binário do pacote |

### Infra Railway e dados

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`infra-module`](#adatechnologyinfra-module) | ligar e desligar ambientes, agenda e custos | `InfraModule` |
| [`infra-ui`](#adatechnologyinfra-ui) | tela de ambientes e custos | `InfraWorkspace` |
| [`module-http`](#adatechnologymodule-http) | rotas como dado: adaptadores fetch e uWebSockets e OpenAPI | `compileRoutes` |
| [`drizzle-provider`](#adatechnologydrizzle-provider) | conexão Drizzle para Bun SQL | `createDrizzleProvider` |
| [`rabbitmq-provider`](#adatechnologyrabbitmq-provider) | filas RabbitMQ | `createRabbitMqProvider` |

### Documentos brasileiros e logística

| Pacote | O que resolve | Entrada |
|---|---|---|
| [`document-intake`](#adatechnologydocument-intake) | ler CRLV, CNH e CCMEI no navegador | `readCrlv`, `extractCnhFields` |
| [`cargo-placement`](#adatechnologycargo-placement) | empacotar carga no baú | `resolveCargoLayout` |

## Convenções comuns

- **Trio `*-contracts` / `*-module` / `*-ui`:** contratos (tipos, schemas zod e portas, sem runtime), módulo com banco e casos de uso, e interface React. O host injeta o que o pacote não abre sozinho: conexão de banco, config, providers. Nenhum módulo lê `process.env`.
- **Módulos com banco** criam um schema Postgres próprio (`catalog`, `notification`, `user`, `scheduling`, ...) com tabela de journal própria, e nunca tocam o `public` do host. Rodar as migrations é `run<Nome>Migrations({ db, migrate })`.
- **drizzle-orm:** `catalog-module`, `expense-module`, `infra-module` e `scheduling-module` declaram peer `>=0.36.0 <1` (não aceitam drizzle 1.x). Os demais módulos aceitam `<2`. `notification-module` traz dois layouts de migration (`layout: 'v1'` para drizzle 1.x); `conversation-module` e `meta-whatsapp-module` publicam só o formato com pastas de timestamp.
- **zod:** os pacotes de contratos e módulos usam zod 3.x (`^3.24.1`; resolve 3.25.76, a última da linha 3); keycloak-admin e os MCPs usam zod 4 (`^4.6.6`, que traz a correção do GHSA-mrhx-c7xc-m3w5). A linha 3 não tem versão corrigida desse aviso: `.max(n)` num array gigante ainda gera uma issue por elemento. Quem expõe rota pública deve limitar o tamanho do corpo no servidor (ex.: `maxRequestBodySize` do `Bun.serve`) até a migração para zod 4.
- **Rotas HTTP:** os módulos com `createXRoutes` entregam uma tabela de rotas (`module-http`); o host escolhe o adaptador `fetch` ou uWebSockets e gera o OpenAPI da mesma tabela. `conversation-module` não entrega tabela e o `meta-whatsapp-module` entrega só a das respostas rápidas (`createMetaWhatsAppQuickReplyRoutes`): no resto o host monta as rotas.
- **`*-ui`:** nenhum faz `fetch` direto; o host implementa a interface de API do pacote e a injeta num `Provider`.
- **Pacotes sem README:** a entrada foi levantada de `src/index.ts`. Quando for adotar, leia o código antes de confiar.
- `packages/backend/meta-business/catalog` não é pacote: guarda cópia da documentação da Meta Commerce. `packages/backend/example/bun-app` é app de exemplo (ignorado pelo changesets), não biblioteca.

## Atendimento e WhatsApp

### @adatechnology/conversation-contracts
- **Versão:** `0.7.0` · `packages/backend/conversation-contracts`
- **Para quê:** Tipos, schemas zod e portas do núcleo de conversa (agnóstico de canal e de assunto). Só contrato, sem runtime.
- **O que você ganha:**
  - Capacidades por canal (`CHANNEL_CAPABILITIES`, `getChannelCapabilities`) e máquina de status de entrega (`advanceDeliveryStatus`)
  - Corpos de requisição prontos (`OpenConversationBody`, `SendMessageBody`, `QuickReplyBody`) para tipar API e frontend com o mesmo schema
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma (só `zod`).
- **Compatibilidade:** Isomórfico.
- **Usado por:** `transportada`
- **Atenção / não verificado:** Sem README.

### @adatechnology/conversation-module
- **Versão:** `0.5.0` · `packages/backend/conversation-module` · subpaths: `./testing`
- **Para quê:** Núcleo de conversa multicanal com banco: conversas, mensagens, anexos, leitura, mensagens não atribuídas e respostas rápidas, atrás de portas.
- **O que você ganha:**
  - Abrir, receber e enviar mensagem, atualizar status, marcar como lida (`OpenConversationUseCase`, `ReceiveMessageUseCase`, `SendMessageUseCase`, `MarkConversationReadUseCase`)
  - Mensagem inbound sem dono atribuída depois a uma conversa (`AttributeInboundMessageUseCase`, `AssignUnassignedToConversationUseCase`)
  - Upload e download de anexo por URL assinada, com checagem de tipo e tamanho (`RequestAttachmentUploadUseCase`, `CreateAttachmentDownloadUrlUseCase`)
  - Respostas rápidas com ordem (`createQuickReply`, `reorderQuickReplies`)
  - E-mail como canal: endereço de resposta com token (`buildReplyAddress`), cabeçalhos de threading, parser MIME e verificação DKIM (`parseEmailMime`, `createDkimVerifier`). O DKIM aceita `ed25519-sha256` e `rsa-sha256`; `rsa-sha1` nunca alinha e chave RSA abaixo de 1024 bits é recusada (RFC 8301, `DKIM_MIN_RSA_KEY_BITS`)
- **Entradas:** `createConversationModule` em `src/ConversationModule.ts`; `runConversationMigrations` em `src/runMigrations.ts`; `./testing` (fakes para o host)
- **Precisa de:** PostgreSQL (Drizzle). Portas do host: `channels` (um `ConversationChannelPort` por canal que não é e-mail) e `clock`; opcionais `emailTransport`, `objectStorage`, `transcriber`, `filterCandidates`. Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <2`; migrations em pastas com timestamp (formato do drizzle-kit 1.x, sem `meta/_journal.json`). Não usa `module-http`: não entrega tabela de rotas.
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** Sem README. Núcleo genérico multicanal; nenhum app do workspace o consome hoje. O produto que fala WhatsApp pela Meta usa `meta-whatsapp-module`, que tem o próprio schema de sessões e mensagens: não são o mesmo módulo.

### @adatechnology/meta-whatsapp-contracts
- **Versão:** `0.6.1` · `packages/backend/meta-whatsapp-contracts` · subpaths: `./testing`
- **Para quê:** Contratos do trio WhatsApp Meta: schemas zod do webhook, tipos do grafo de fluxo, portas de canal e erros. Só contrato.
- **O que você ganha:**
  - Schemas do webhook da Meta (`whatsAppWebhookPayloadSchema`, mensagens, status, qualidade, template)
  - **Origem de anúncio "clique para o WhatsApp"** (a publicar na próxima minor): `whatsAppMessage.referral` (`whatsAppMessageReferralSchema`, tipo `WhatsAppMessageReferral`: `source_url`, `source_id`, `source_type`, `headline`, `body`, `media_type`, `image_url`, `video_url`, `thumbnail_url`, `ctwa_clid`; chaves novas da Meta passam) e o tipo `InboundReferralParams` do hook `onReferralReceived`
  - Modelo do grafo de fluxo compartilhado com o editor visual: nós `question`, `entrada_choice`, `action`, `menu`, `condition`; ações `handoff`, `rate_limited_handoff`, `send_product_list`, `send_media`; salto entre fluxos `flow:<chave>` (`FLOW_ACTION_KIND`, `flowGraphNodesSchema`, `isCrossFlowTarget`)
  - Limites do WhatsApp para botões e listas (`WHATSAPP_CHOICE_LIMIT`)
  - **Respostas rápidas** (a publicar na 0.7.0): `whatsAppQuickReplyInputSchema`, `listWhatsAppQuickRepliesQuerySchema`, `WhatsAppQuickReply`, limites (`QUICK_REPLY_LIMITS`: título 40, atalho 20, texto 1000, 500 por empresa), `QUICK_REPLY_SHORTCUT_PATTERN` e erros `QuickReplyNotFoundError` (404), `QuickReplyShortcutTakenError` (409) e `QuickReplyLimitReachedError` (422)
  - `./testing`: builders de payload inbound (`buildInboundTextPayload`, `buildInboundInteractivePayload`, `buildInboundAudioPayload`, `buildInboundMediaPayload`) que rodam também no navegador e alimentam o simulador
- **Entradas:** `src/index.ts`; `src/flow.types.ts`; `src/testing/inboundPayloads.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico (o `./testing` não toca `node:crypto`).
- **Usado por:** `ada-technology`, `comandada`, `quickcart`, `transportada`, `financing-chatbot`, `supermercado-noemia`
- **Atenção / não verificado:** Sem README.

### @adatechnology/meta-whatsapp-module
- **Versão:** `0.8.1` · `packages/backend/meta-whatsapp-module` · subpaths: `./testing`
- **Para quê:** Módulo de atendimento pela WhatsApp Cloud API, com banco: webhook, sessões, mensagens, **motor de fluxos (robô)**, takeover humano, mídia e transcrição.
- **O que você ganha:**
  - Webhook com verificação de assinatura, desafio de verificação e deduplicação idempotente (`ReceiveWebhookUseCase`, `verifyWebhookSignature`, `claimWebhookDelivery`)
  - **Atribuição de anúncio "clique para o WhatsApp"** (a publicar na próxima minor): a mensagem entregue aos hooks traz `message.referral` (inclui `ctwa_clid`), e `hooks.onReferralReceived({ companyId, referral, message, session, contact })` roda uma vez por mensagem com `referral`, em modo bot ou humano (o `onMessageReceived` não roda em humano)
  - **Motor de fluxos:** `FlowInterpreter` executa o grafo (`question`, `entrada_choice`, `menu`, `condition`, `action`) com contexto, salto entre fluxos e limite de passos; ações plugáveis (`createSendProductListAction`, `createSendMediaAction`, handoff)
  - Grafos de fluxo persistidos com lock otimista e cache opcional (`FlowGraphRepository`, `Create/Save/Get/List/DeleteFlowGraphUseCase`); `GetLiveFlowPositionsUseCase` mostra em que nó cada conversa está
  - **Runner de fluxo** (`features.flowRunner`): pergunta de horário (`questionType: 'time'`, faixas permitidas pelo contexto), validador do host (`validateAnswer`), textos do bot resolvidos por empresa/conversa (`FlowConfigText`: string ou `(ctx) => string | undefined`), escolha digitada casada com o título já interpolado, `listButtonLabel` (nó ou config) com `{{chave}}`
  - **Origem do grafo (`origin: 'seed' | 'edited'`, `seedVersion`):** o produto atualiza grafos semeados que ninguém editou com `module.flows.reseed` (`ReseedFlowGraphUseCase`; troca só `seed` de outra versão, nunca toca `edited`, idempotente por `seedVersion`)
  - **Retentativa do envio do robô** (`flowRunner.sendRetry`: tentativas, backoff exponencial, `shouldRetry`; só falha de rede, mensagem a mensagem, sem reenviar o que já saiu); falha final chega em `onFlowRunnerError` com `details.send`
  - Histórico de mensagens com cursor composto `(created_at, id)`: `ListMessagesUseCase`/`MessageRepository.listByConversation` aceitam `beforeId` (cursor lido da própria linha, em microssegundos)
  - Takeover humano e devolução ao robô (`TakeoverConversationUseCase`, `ReleaseConversationUseCase`)
  - **Respostas rápidas por empresa** (a publicar na 0.12.0; só texto, sem anexos): tabela `meta_whatsapp.quick_replies` (atalho único por empresa, ordem por `sortOrder`), `module.quickReplies.{list,create,update,delete}` e `createMetaWhatsAppQuickReplyRoutes({ module, scopes? })` (`module-http`): `GET`/`POST /quick-replies`, `PUT`/`DELETE /quick-replies/:id`. Leitura para qualquer agente autenticado; escrita exige `quick-replies:write` (`QUICK_REPLY_SCOPE`; vocabulário do host em `scopes`). O painel liga pelo `createMetaWhatsAppQuickRepliesClient` do `conversations-ui`
  - Tempo real por SSE com ticket (`SseHub`, `issueSseTicket`); eventos em `conv:<número>` trazem `companyId`
  - Mídia inbound no storage e áudio transcrito em `auto` ou `onDemand` (`IngestInboundMediaUseCase`, `TranscribeAudioUseCase`)
  - Suporte ao simulador: `features.previewMedia` aceita mídia `preview-upload:<chave>` vinda do preview (desligado por padrão: em produção seria leitura arbitrária do bucket)
  - LGPD: `features.redactInboundLocation`, exportar e excluir conversa, purga de documentos expirados
  - Marcação de mensagem ofensiva via `providers.moderator` (ver `text-moderation`)
- **Entradas:** `createMetaWhatsAppModule` em `src/createMetaWhatsAppModule.ts`; `FlowInterpreter` em `src/flows/FlowInterpreter.ts`; `WhatsAppChannelAdapter` em `src/channel/WhatsAppChannelAdapter.ts`; `runMetaWhatsAppMigrations` em `src/runMigrations.ts`; `./testing`: builders de payload inbound para scripts e testes
- **Precisa de:** PostgreSQL (Drizzle). Config: `phoneNumberId`, `accessToken`, `webhookVerifyToken`, `appSecret` (o módulo não lê `process.env`). Providers opcionais: `objectStorage` (com `getObject`, para transcrição sob demanda e preview), `cache` (Redis do host, para cache de grafos), `realtime`, `subjectResolver`, `catalog` (`CatalogPort`, habilita `send_product_list`), `moderator`, `transcription`. `features.flowEngine=false` desliga o motor para quem conduz a conversa por código próprio. Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <2` (o tipo de `db` checa hosts 0.x contra `MetaWhatsAppDatabaseShape`, em vez de cair em `any`); schema `meta_whatsapp`; migrations em pastas com timestamp (formato 1.x). Não entrega tabela de rotas: o host monta webhook e rotas HTTP.
- **Usado por:** `ada-technology`, `comandada`, `quickcart`, `transportada`, `financing-chatbot`, `supermercado-noemia`
- **Atenção / não verificado:** Sem README: capacidades levantadas de `src/index.ts` e do código. O editor visual do grafo é `conversations-ui/flows` e o simulador de cliente é `conversations-ui/preview`.

### @adatechnology/meta-whatsapp-provider
- **Versão:** `0.4.0` · `packages/backend/meta-whatsapp-provider`
- **Para quê:** Cliente da WhatsApp Cloud API (Meta): mensagens, templates e conversão de áudio de saída.
- **O que você ganha:**
  - `WhatsAppMessageProvider` (envio) e `WhatsAppTemplateProvider` (templates)
  - `normalizeOutboundAudio` e `createFfmpegTranscoder`: convertem áudio para o formato aceito pelo WhatsApp
  - Erros tipados (`WhatsAppWindowExpiredError`, `WhatsAppRejectionError`, `WhatsAppTemplateDuplicateError`)
- **Entradas:** `createWhatsAppProvider` em `src/index.ts`
- **Precisa de:** Token e `phoneNumberId` da Meta; `ffmpeg` no host só para transcodificar áudio.
- **Compatibilidade:** Bun/Node.
- **Usado por:** `ada-technology`, `comandada`, `quickcart`, `transportada`, `financing-chatbot`, `supermercado-noemia`, `reservada`
- **Atenção / não verificado:** Sem README.

### @adatechnology/meta-graph-core
- **Versão:** `0.3.0` · `packages/backend/meta-graph-core`
- **Para quê:** Base comum das APIs Graph da Meta: cliente HTTP, erros, validação de resposta e assinatura de webhook.
- **O que você ganha:**
  - `graphFetch`, `buildGraphUrl`, `parseGraphResponse`
  - `isValidWebhookSignature`, `isValidWebhookChallenge`, `buildWebhookDeliveryKey`
  - Erros (`MetaGraphError`, `isDeterministicMetaRejection`)
- **Entradas:** `src/index.ts`
- **Precisa de:** Token da Meta.
- **Compatibilidade:** Bun/Node.
- **Usado por:** `ada-technology`, `financing-chatbot`
- **Atenção / não verificado:** Sem README.

### @adatechnology/evolution-whatsapp-provider
- **Versão:** `0.3.0` · `packages/backend/evolution-whatsapp-provider`
- **Para quê:** Cliente da Evolution API (WhatsApp não oficial, auto-hospedado) com o mesmo contrato de canal do provider da Meta.
- **O que você ganha:**
  - Texto, mídia, estado da conexão e leitura de webhook (`parseEvolutionWebhook`, `verifyEvolutionWebhookSecret`)
  - Grupos: enviar para `@g.us` e detectar menção ao bot (`evolutionMentionsNumber`)
- **Entradas:** `EvolutionWhatsAppChannel` em `src/index.ts`
- **Precisa de:** Instância própria da Evolution API. A Meta não autoriza esse protocolo: o número pode ser banido (aviso do README).
- **Compatibilidade:** Bun/Node.
- **Usado por:** `transportada`

### @adatechnology/conversations-ui
- **Versão:** `0.17.0` · `packages/frontend/conversations-ui` · subpaths: `./flows`, `./whatsapp`, `./preview`, `./participant`, `./styles.css`
- **Para quê:** Interface de atendimento (inbox, conversa no desenho do WhatsApp, documentos, respostas rápidas, templates), **editor visual de fluxos** e **simulador de conversa**.
- **O que você ganha:**
  - **Simulador de conversa sem a Meta:** `ConversationSimulatorPanel` e `ConversationPreview` (moldura com título, telefone, mídia e gravação de áudio) ligados a um transporte. `createPreviewBridgeClient` é o recomendado: manda um comando semântico (`text`, `buttonReply`, `listReply`, `audio`, `media`) a uma rota do próprio host, que monta e assina o payload, sem segredo no bundle. `createPreviewWebhookClient` assina HMAC no navegador e serve só para execução local
  - **Novo contato de teste no workspace:** `simulator.createTestContact` abre o simulador sem conversa selecionada; número de teste (dígitos começando com `0`) aparece como "Contato de teste 1234", não como telefone (`isTestContactNumber`). `contextLabels` troca os rótulos do painel de contexto embutido
  - Dados de demonstração: `createMockConversationsApi`, `createMockSSEProvider`, `PREVIEW_CONVERSATIONS`, `startPreviewScript`
  - **Editor visual de fluxos (robô):** `FlowsWorkspace` (tela completa; o host implementa `FlowsWorkspaceApi`) e as peças `FlowMapCanvas`, `FlowPalette`, `FlowNodePanel`, `FlowLegend`, `validateGraph`, `computeAutoLayout`; **prévia no desenho do WhatsApp** em `FlowWhatsAppPreview`; posições vivas das conversas no mapa (`countLiveByNode`); `validateGraph` mede rótulo de botão/linha/botão de lista com `{{variável}}` sobre o exemplo da variável (`variableExamples`, também prop de `FlowsWorkspace`) e só avisa quando falta exemplo; campos de horário (`minTime`/`maxTime`/faixas) e `possibleNext` (destinos que uma action pode devolver, desenhados tracejados)
  - Histórico paginado por cursor composto: `fetchMessages` recebe `before` + `beforeId` (mensagem mais antiga da tela), então mensagens no mesmo instante não somem nem se repetem
  - **Tela de notebook** (0.25.0): o painel da conversa rola inteiro, a conversa guarda altura útil (15rem; 8,75rem abaixo de 36rem de altura), o campo de resposta fica preso no rodapé e a conversa abre no fim (`usePaneScrollToEnd`); filtros de janela cabem numa coluna de 340 px. `ConversationContextPanel` com `density="compact"` mostra um item por linha (ícone, rótulo e valor), quantas colunas couberem e sem teto de altura; o "✓ N" do cabeçalho só aparece quando há pendência; em tela baixa (`useIsShortScreen`, até 820 px) a faixa de mensagens prontas some (fica o ⚡), o resumo nasce recolhido e o cabeçalho encolhe
  - **`ItemPicker`** (0.25.0): escolher vários itens para mandar na conversa (pacotes, produtos, horários) com busca sem acento, "Marcar todos"/"Marcar os da busca", "Limpar", volta à sugestão do host (`suggestedIds` + `labels.selectSuggested`) e etiqueta por item; o host monta a mensagem
  - **Modelo para voltar a falar** (0.26.0): com a janela de 24 h fechada, o botão de modelo abre a escolha (`ConversationTemplateModal`) com os modelos que o host devolve em `listTemplates(conversationId)`, texto já preenchido; a atendente escolhe e envia
  - Inbox e conversa: `ConversationsWorkspace`, `ConversationPane`, `MessageBubble`, `MessageComposer`, `RichMessageComposer`, `AudioRecorderButton`, `AudioTranscription`, `InteractiveMessage` (botões e listas), `WindowExpiredNotice` (janela de 24 h)
  - Respostas rápidas (`QuickRepliesWorkspace`, `QuickRepliesPicker`), documentos (`DocumentsLibrary`, `DocumentsWorkspace`), configuração de templates do WhatsApp (`WhatsAppTemplatesSettings`, `WhatsAppCreateTemplateForm`), boas-vindas e despedida (`WelcomeFarewellForm`), transcrição (`TranscriptionSettingsForm`)
  - **Cliente das respostas rápidas do módulo:** `createMetaWhatsAppQuickRepliesClient({ baseUrl, getHeaders? })` devolve `listQuickReplies`, `createQuickReply`, `updateQuickReply` e `deleteQuickReply` prontos para espalhar em `ConversationsApi` ou passar ao `QuickRepliesWorkspace`/`QuickRepliesPicker`; desembrulha `{ data }`, traduz a validação para `details` por campo e propaga `QUICK_REPLY_SHORTCUT_TAKEN` (`QuickRepliesApiError`). Só texto: sem a porta de anexos, a tela não oferece anexos (a publicar na 0.18.0)
  - `./participant`: a conversa vista por quem participa (`ParticipantConversations`, `ConversationThread`), com adapter REST
  - Tema por variáveis CSS, modo escuro (`useDarkMode`), textos por `ConversationLocalesProvider`
  - Slot opt-in `renderExport({ total, page, pageSize, pageCount, filters })` em `DocumentsWorkspace` para o botão de exportar planilha do host (a lista de conversas já tem `renderFilters(inbox)`)
- **Entradas:** `ConversationSimulatorPanel` em `src/preview/ConversationSimulatorPanel.tsx`; `createPreviewBridgeClient` em `src/preview/createPreviewBridgeClient.ts`; `FlowsWorkspace` em `src/flows/FlowsWorkspace.tsx`; `FlowWhatsAppPreview` em `src/flows/FlowWhatsAppPreview.tsx`; `ConversationsWorkspace` em `src/workspace/`; Subpaths: `./flows`, `./preview`, `./participant`, `./styles.css` (`./whatsapp` existe no `exports`, mas hoje não exporta nada)
- **Precisa de:** API REST do host injetada por `ConversationsProvider` (tipo `ConversationsApi` em `src/providers/types.ts`) e SSE. O lado servidor do simulador é do host: uma rota que receba o comando e entregue ao `meta-whatsapp-module` o webhook assinado (builders em `meta-whatsapp-contracts/testing`). `@xyflow/react` é peer do editor de fluxos. Peers: `@xyflow/react`, `react`, `react-dom`.
- **Compatibilidade:** React 18+, ESM, CSS em `./styles.css`; Tailwind do host.
- **Usado por:** `ada-technology`, `comandada`, `quickcart`, `transportada`, `supermercado-noemia`, `financing-chatbot`
- **Atenção / não verificado:** O README tem 41 KB, centrado na visão do participante. O ADR `docs/adr/0002-flows-workspace.md` registra que o `financing-chatbot` ainda mantém fork local das peças do editor.

### @adatechnology/web-chat-widget
- **Versão:** `0.1.0` · `packages/frontend/web-chat-widget` · subpaths: `./simulator`
- **Para quê:** Chat de site como Web Component nativo, sem framework, em shadow DOM fechado.
- **O que você ganha:**
  - Elemento customizado registrado ao importar (`registerAdaChatWidget`, `WIDGET_TAG_NAME`); o atributo `api-base` é obrigatório
  - `./simulator`: `createWebChatSimulatorClient`, um transporte do simulador de conversa para o canal de chat web
- **Entradas:** `AdaChatWidget` em `src/AdaChatWidget.ts`; `createWebChatSimulatorClient` em `src/simulator/createWebChatSimulatorClient.ts`
- **Precisa de:** API do produto hospedeiro, que confere o `Origin`.
- **Compatibilidade:** Qualquer página; sem React.
- **Usado por:** `ada-technology`

### @adatechnology/audio-transcription-provider
- **Versão:** `0.1.0` · `packages/backend/audio-transcription-provider` · subpaths: `./whisper-local`
- **Para quê:** Fala em texto: Groq/Whisper hospedado por padrão, whisper.cpp local opcional, encadeáveis.
- **O que você ganha:**
  - `createGroqTranscriber` (usa `fetch`, sem dependências)
  - `createTranscriberChain`: engine de reserva por configuração
  - `./whisper-local`: `createWhisperLocalTranscriber` (modelo ggml local)
  - `collapseRepetitions` contra loops de repetição do Whisper
- **Entradas:** `src/index.ts`; `./whisper-local`
- **Precisa de:** Chave Groq passada por parâmetro (o pacote não lê `process.env`); o engine local exige `whisper-cli`, `ffmpeg` e modelo no disco.
- **Compatibilidade:** Node 18+ e Bun. Standalone: não depende de pacotes WhatsApp.
- **Usado por:** `ada-technology`, `quickcart`, `transportada`, `supermercado-noemia`, `entrelacos`, `ativada`

### @adatechnology/text-moderation
- **Versão:** `0.2.0` · `packages/backend/text-moderation`
- **Para quê:** Detecção de linguagem ofensiva em pt-BR, extensível pelo produto.
- **O que você ganha:**
  - `createTextModerator` com `extraTerms`, `allowedTerms` e `isEnabled`
  - Casamento por palavra: nomes como Paulo e Paula nunca são marcados
- **Entradas:** `createTextModerator`, `parseTermList` em `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico, sem log nem I/O.
- **Usado por:** `quickcart`, `supermercado-noemia`

### @adatechnology/audio-transcription-mcp
- **Versão:** `0.1.0` · `packages/mcp/audio-transcription-mcp`
- **Para quê:** Servidor MCP que expõe transcrição Whisper local como ferramenta.
- **O que você ganha:**
  - Transcrever arquivo de áudio sem chave de API e sem upload
- **Entradas:** `claude mcp add ada-transcription -- bunx @adatechnology/audio-transcription-mcp`
- **Precisa de:** `whisper-cli`, `ffmpeg` e modelo ggml (README recomenda `large-v3-turbo`).
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência

## Timers duráveis

### @adatechnology/job-queue-contracts
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0` pelo changeset) · `packages/backend/job-queue-contracts`
- **Para quê:** Contratos dos timers duráveis por referência: pedido de agendamento, job, porta, erros tipados e hooks.
- **O que você ganha:**
  - `JobQueuePort`: `schedule` (idempotente por `idempotencyKey`), `cancelByReference`, `reschedule`, `listByReference`, `listFailed`, `retry({ jobId, actor })`
  - `JobStatus` (`pending`, `running`, `done`, `failed`, `cancelled`), `ScheduleJobParams`, `JobRecord`
  - `JobHandler` (`({ job, signal })`, entrega pelo menos uma vez); `PermanentJobError` (não repete) contra qualquer outro erro (repete com backoff)
  - `JobQueueHooks` (`onExhausted`, `onRetried`), `ClockPort`, `LoggerPort`, `validateScheduleParams`
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico.
- **Usado por:** nenhum ainda.

### @adatechnology/job-queue-module
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/backend/job-queue-module` · subpath: `./testing`
- **Para quê:** Timers duráveis em PostgreSQL ligados a uma referência do domínio (reserva, pedido, cobrança): agendar, cancelar, reagendar, executar com retry e reprocessar à mão. Sem Redis nem broker.
- **O que você ganha:**
  - `createJobQueueModule({ db, handlers, hooks?, logger?, clock?, worker? })` → `{ queue, worker }`; `runJobQueueMigrations({ db, layout? })`
  - **`schedule` dentro da transação do host** (`{ transaction }`): a reserva e o timer nascem juntos; rollback não deixa timer órfão. Idem `cancelByReference` e `reschedule`
  - Worker com pool de concorrência, `FOR UPDATE SKIP LOCKED` + lease (renovado por heartbeat, relógio do banco), timeout de handler (`handlerTimeoutMs`, `AbortSignal`), fencing por token de claim, backoff exponencial com jitter até `maxAttempts`, retomada de worker que morreu, parada graciosa, retenção de `done`/`cancelled`
  - **Fluxo crítico da casa:** persistente, idempotente, retry, status visível (`listFailed`), reprocesso manual auditado (`retry` grava quem e quando), `onExhausted` para alertar a equipe
  - `./testing`: `createInMemoryJobQueue` e `createFakeClock` para o teste do host
- **Entradas:** `createJobQueueModule` em `src/JobQueueModule.ts`; `runJobQueueMigrations`
- **Precisa de:** PostgreSQL (Drizzle). Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <2`; schema `job_queue`; **dois layouts de migration** (journal e `migrations-v1`; drizzle-orm 1.x passa `layout: 'v1'`).
- **Usado por:** nenhum ainda.

## Feriados e dias úteis

### @adatechnology/holidays
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0` pelo changeset) · `packages/backend/holidays`
- **Para quê:** Feriados nacionais brasileiros e aritmética de dias úteis, funções puras, sem dependências. Datas são `'YYYY-MM-DD'` locais (sem fuso para errar).
- **O que você ganha:**
  - `listNationalHolidays({ year })`: nacionais fixos (inclui 20/11, nacional desde 2024), Sexta-feira Santa e, com `kind: 'optional'`, Carnaval (seg/ter), Quarta de Cinzas e Corpus Christi
  - `createHolidayCalendar({ extraHolidays?, includeOptional? })` → `isHoliday`, `holidayOn`, `holidaysBetween`, `isBusinessDay`, `addBusinessDays` (negativo = antes), `businessDaysBetween`, `bridgeDays({ year })` (emendas: feriado de terça → segunda, de quinta → sexta)
  - `easterSunday({ year })`, `toLocalDate({ instant, timeZone })`, `localDateToWeekday`, `addDaysToLocalDate`
  - Feriado estadual, municipal ou da empresa: o host injeta em `extraHolidays` (`kind: 'state' | 'municipal' | 'custom'`); o pacote não traz tabela por UF
- **Entradas:** `createHolidayCalendar` em `src/createHolidayCalendar.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico (Node, Bun, navegador); usa `Intl` para fuso.
- **Usado por:** nenhum ainda (previsto: `reservada`).

## Notificações e e-mail

### @adatechnology/notification-contracts
- **Versão:** `0.5.0` · `packages/backend/notification-contracts`
- **Para quê:** Contratos do trio de notificações: entidades, canais, portas de driver e do host, schemas zod, eventos.
- **O que você ganha:**
  - Canais `inbox`, `push`, `email`, `whatsapp` (`NOTIFICATION_CHANNEL`)
  - Portas `PushDriverPort`, `EmailDriverPort`, `WhatsAppDriverPort`, `RecipientResolverPort`, `QueuePort`, `RealtimeNotifierPort`
  - Limites de anexo de e-mail (`checkEmailAttachment`) e schemas de web push
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico.
- **Usado por:** `ada-technology`, `quickcart`, `transportada`, `supermercado-noemia`, `entrelacos`

### @adatechnology/notification-module
- **Versão:** `0.6.0` · `packages/backend/notification-module` · subpaths: `./queue/bullmq`, `./queue/amqp`, `./queue/postgres`, `./openapi`, `./testing`
- **Para quê:** Notificação multicanal (inbox, push, e-mail, WhatsApp) com banco, preferência por usuário, silêncio, deduplicação, agendamento, retry e supressão.
- **O que você ganha:**
  - Enviar para vários canais numa chamada (`SendNotificationUseCase`), com worker e cron prontos (`createNotificationWorker`, `createNotificationSchedules`)
  - **Modelos de mensagem versionados:** `UpsertTemplateUseCase`, `SeedDefaultTemplatesUseCase`; e-mail padrão `notification.standard-email` com **restaurar padrão**, que grava versão nova e mantém o histórico (`module.standardEmail.restoreDefault`)
  - Inbox com contador e SSE; preferências e políticas por categoria; dispositivos de push
  - Supressão por bounce e complaint (a chave é o HMAC do endereço, nunca o e-mail em claro)
  - Rotas HTTP prontas (`createNotificationRoutes`) para `Bun.serve` e uWebSockets via `module-http`; OpenAPI em `./openapi`. **Escopos exigidos:** `notification:admin` nas rotas `admin` e `notification:send` (ou admin) no envio por máquina (`NOTIFICATION_SCOPE`; vocabulário do host via `scopes`)
  - Fila é porta: adaptadores BullMQ (`./queue/bullmq`), AMQP (`./queue/amqp`) e **Postgres durável** (`./queue/postgres`, `createPostgresQueue({ db })`: sem broker, sobrevive a restart, `FOR UPDATE SKIP LOCKED` + lease, retenção; tabela `notification.queue_jobs` na migration `0002`)
  - **Fluxos críticos** (regra da casa: fila persistente, idempotência, retry, status visível, reprocesso auditado): a fila Postgres + `deliveries.status/attempt` + hook `onDeliveryFailed` dão a base; o README tem a seção "Fluxos críticos"
  - Timer de domínio (expirar reserva, cobrar depois) não é entrega de notificação: use a fila genérica `job-queue-module` (timers duráveis por referência, mesma base Postgres/lease)
- **Entradas:** `createNotificationModule` em `src/NotificationModule.ts`; `createNotificationRoutes` em `src/http/routes.ts`; `createNotificationWorker` em `src/worker`; `runNotificationMigrations`
- **Precisa de:** PostgreSQL (Drizzle); drivers injetados (`email-provider`, `push-provider`, WhatsApp); fila opcional (BullMQ/Redis, RabbitMQ ou a própria fila Postgres). Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <2`; schema `notification`; **dois layouts de migration**: journal (drizzle-orm 0.x) e `migrations-v1` (1.x). Host com drizzle-orm 1.x passa `layout: 'v1'`.
- **Usado por:** `ada-technology`, `quickcart`, `transportada`, `supermercado-noemia`, `entrelacos`

### @adatechnology/email-provider
- **Versão:** `0.1.5` · `packages/backend/email-provider`
- **Para quê:** E-mail por SMTP, Resend ou SES atrás de uma porta, com parsers de bounce e complaint.
- **O que você ganha:**
  - `createEmailProvider({ driver })` ou fábricas diretas por driver
  - `parseResendWebhook`, `parseSesNotification` (recibos)
  - `buildMimeMessage` e anexos por URL (`fetchAttachments`)
- **Entradas:** `src/index.ts`
- **Precisa de:** Credenciais do driver; peers opcionais `nodemailer`, `resend`, `@aws-sdk/client-sesv2`. Peers: `nodemailer`, `resend`, `@aws-sdk/client-sesv2`.
- **Compatibilidade:** Bun/Node. Stateless.
- **Usado por:** `ada-technology`, `quickcart`, `transportada`, `supermercado-noemia`

### @adatechnology/push-provider
- **Versão:** `0.2.1` · `packages/backend/push-provider`
- **Para quê:** Push por Expo, FCM e Web Push (VAPID) atrás de uma porta.
- **O que você ganha:**
  - `createPushProvider({ driver })`
  - Expo em lote, FCM e Web Push com criptografia RFC 8291 (`generateVapidKeys`)
- **Entradas:** `src/index.ts`
- **Precisa de:** `firebase-admin` (peer opcional) só para FCM; chaves VAPID para web push. Peers: `firebase-admin`.
- **Compatibilidade:** Bun/Node. Stateless.
- **Usado por:** `transportada`, `entrelacos`

### @adatechnology/notification-client
- **Versão:** `0.4.0` · `packages/frontend/notification-client`
- **Para quê:** Cliente isomórfico das rotas de notificação: HTTP tipado, registro de dispositivo e stream em tempo real.
- **O que você ganha:**
  - `createNotificationClient`, `subscribeToNotificationStream` (SSE)
  - Web Push (`subscribeWebPush`) e Expo (`createExpoPushRegistration`)
- **Entradas:** `src/index.ts`
- **Precisa de:** API do `notification-module`.
- **Compatibilidade:** React Native, web, Node e Bun.
- **Usado por:** `ada-technology`, `quickcart`, `transportada`, `entrelacos`, `supermercado-noemia`

### @adatechnology/notification-ui
- **Versão:** `0.6.4` · `packages/frontend/notification-ui` · subpaths: `./headless`, `./styles.css`
- **Para quê:** Interface de notificações (sino, inbox, preferências) e tela de administração dos modelos de mensagem.
- **O que você ganha:**
  - `NotificationProvider`, `NotificationBell`, `NotificationList`, `PreferencesPanel`, `NotificationsWorkspace`
  - `NotificationSettingsWorkspace`: editor de modelos com editor de código HTML para e-mail, barra de formatação e `TemplatePreview` (prévia com moldura)
  - Camada headless em `./headless`
- **Entradas:** `src/index.ts`; `./headless`; `./styles.css`
- **Precisa de:** API compatível com `notification-module`, via `notification-client`. Peers: `@tanstack/react-query`, `react`, `react-dom`.
- **Compatibilidade:** React 18+, peer `@tanstack/react-query`.
- **Usado por:** `ada-technology`, `quickcart`, `transportada`, `entrelacos`, `supermercado-noemia`

## Usuários, identidade e segurança

### @adatechnology/user-contracts
- **Versão:** `0.2.0` · `packages/backend/user-contracts`
- **Para quê:** Contratos de autenticação e usuário: tipos, schemas, erros, eventos e portas.
- **O que você ganha:**
  - Tipos de usuário e avatar, eventos e portas de provedor de autenticação
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico.
- **Usado por:** `ada-technology`, `quickcart`, `transportada`, `supermercado-noemia`, `entrelacos`
- **Atenção / não verificado:** Sem README.

### @adatechnology/user-module
- **Versão:** `0.10.0` · `packages/backend/user-module` · subpaths: `./schema`, `./http/fetch`, `./http/uws`, `./openapi`
- **Para quê:** Autenticação local e Keycloak, sessão com refresh, reset de senha e perfil, com banco.
- **O que você ganha:**
  - Login local e via Keycloak (`AuthenticateLocalUseCase`, `AuthenticateKeycloakUseCase`)
  - Access token próprio em EdDSA (0.9.0): `accessToken.signingKey` (Ed25519, com `kid`) e `verificationKeys` migram do HS256 em quatro passos sem derrubar sessão (tabela no README); sem eles o HS256 de sempre, igual byte a byte
  - ML-DSA-44/65/87 nos tokens próprios (0.10.0): o algoritmo sai da chave (Ed25519 → EdDSA, ML-DSA → ML-DSA), então EdDSA → ML-DSA é uma rotação comum; chave de outro tipo é recusada na configuração. ML-DSA pede Bun 1.4+ ou Node 24.7+, e o token (~4,6 KB) não cabe em cookie
  - Token do Keycloak verificado pelo `@adatechnology/cryptography` (0.8.0): `iss` e `aud` obrigatórios (`config.keycloak.audience`, padrão `clientId`, pede um mapper de audiência no realm), algoritmos `RS256` e `EdDSA` por padrão (`config.keycloak.algorithms`), Keycloak fora do ar é `503` e as claims inteiras chegam ao `attributeMapping`
  - Criar usuário, perfil e listar equipe (`CreateUserUseCase`, `UpdateProfileUseCase`, `ListUsersUseCase`)
  - Sessão com refresh token e cookie (`RefreshSessionUseCase`, `SignOutUseCase`)
  - Reset de senha por e-mail (`RequestPasswordResetUseCase`, `ConfirmPasswordResetUseCase`)
  - Administrador define a senha de outra pessoa (`PUT /admin/users/:id/password`, `SetUserPasswordUseCase`): revoga as sessões dela, auditado por `onPasswordChanged` com `changedByUserId`
  - Cookie de refresh com `sameSite` `lax` (padrão), `none` ou `strict`
  - Avatar por storage injetável
  - "Lembrar de mim" opcional no login: `rememberMe` + `refreshToken.rememberExpiresInSeconds` / `sessionExpiresInSeconds`; a escolha fica gravada no refresh token (servidor) e `refreshToken.absoluteExpiresInSeconds` põe teto absoluto na sessão; `parseRefreshCookieValue` exportado
  - Bloqueio progressivo por tentativas falhas (`config.lockout`): `lockMultiplier`, `maxLockMinutes`, `forgiveAfterMinutes` (padrão sem escalada: duração fixa) e `identifierSecret`, que bloqueia também e-mail inexistente (grava só o HMAC). Usa `login-lockout`; migration `0004` acrescenta `lock_level`, `last_failed_login_at` e `user.login_lockouts`
  - Rotas prontas (`createUserRoutes`; adaptadores `./http/fetch`, `./http/uws`, `./openapi`)
- **Entradas:** `createUserModule` em `src/UserModule.ts`; `createUserRoutes` em `src/http/`; `runUserMigrations`
- **Precisa de:** PostgreSQL (Drizzle). Providers opcionais: `refreshTokenStore`, `email` (reset de senha), `keycloak` (verificador), `avatar`. Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <2`; schema `user`; migrations com `meta/_journal.json`.
- **Usado por:** `ada-technology`, `quickcart`, `transportada`, `supermercado-noemia`, `entrelacos`
- **Atenção / não verificado:** Sem README no `user-contracts`; o `user-module` documenta o lockout no próprio README.

### @adatechnology/login-lockout
- **Versão:** `0.1.0` (nova) · `packages/backend/login-lockout` · subpath: `./drizzle`
- **Para quê:** Bloqueio progressivo de login para qualquer app (convidado por telefone, equipe por e-mail, PIN): cada bloqueio dura o dobro do anterior até um teto, e um dia sem falhas perdoa.
- **O que você ganha:**
  - `createLoginLockout({ store, secret, policy? })`: `check`, `assertNotLocked` (lança `LoginLockedError` genérico com `retryAfterSeconds`), `registerFailure`, `clear`
  - Identificador desconhecido bloqueia igual ao real; só o HMAC é gravado (nunca telefone ou e-mail); chave por combinação (`[ip, telefone]`)
  - `./drizzle`: `createDrizzleLockoutStore`, tabela `loginLockouts` (ou `loginLockoutColumns()` dentro do seu `pgSchema`); atualização atômica (`FOR UPDATE`)
  - Política pura exportada (`applyFailure`, `lockMinutesForLevel`, `resolveLockoutPolicy`) e `createInMemoryLockoutStore` para teste
- **Entradas:** `src/index.ts`; `src/drizzle/index.ts`
- **Precisa de:** PostgreSQL (Drizzle) para o armazenamento persistente; a migration da tabela é do host (o `user-module` já a traz).
- **Compatibilidade:** Bun/Node; peer opcional `drizzle-orm` `>=0.36.0 <2`.
- **Usado por:** `user-module`

### @adatechnology/user-ui
- **Versão:** `0.2.0` · `packages/frontend/user-ui`
- **Para quê:** Telas de login, recuperação de senha, perfil e gestão de equipe, com API injetada.
- **O que você ganha:**
  - `UserWorkspace`, `SignInScreen`, `ForgotPasswordScreen`, `ResetPasswordScreen`, `ProfileEditForm`, `ChangePasswordForm`
  - `SignInScreen showRememberMe` (caixa "Lembrar de mim", opt-in)
  - `TeamWorkspace` define a senha de outra pessoa quando a `UserApi` traz `setTeamMemberPassword` (`TeamMemberPasswordForm`)
  - `TeamWorkspace` (equipe e papéis via `buildDefaultTeamRoles`), `AvatarPicker` com recorte de fundo (`image-cutout`)
  - Slot opt-in `renderExport({ total, page, pageSize, pageCount, filters })` em `TeamWorkspace` para o botão de exportar planilha do host
- **Entradas:** `src/index.ts`
- **Precisa de:** API compatível com `user-module` (`UserProvider`, `useUserApi`). Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** `ada-technology`, `quickcart`, `supermercado-noemia`
- **Atenção / não verificado:** Sem README.

### @adatechnology/keycloak-jwt
- **Versão:** `0.2.1` · `packages/backend/keycloak-jwt`
- **Para quê:** Verificação estrita de access token do Keycloak (JWKS remoto) para aplicações Bun.
- **O que você ganha:**
  - `createKeycloakJwtVerifier` exige `iss`, `aud`, `exp`, `sub`, `kid` e algoritmo permitido; aceita `requiredClaims`
  - aceita `EdDSA` (Ed25519) além de RS/PS/ES, para migrar o realm de RS256 para EdDSA aceitando os dois durante a convivência
  - Keycloak fora do ar é sempre `JWKS_UNAVAILABLE`, nunca token inválido, também no Bun 1.3, que recusa conexão com `Error` comum e não `TypeError` (0.2.1)
- **Entradas:** `src/index.ts`
- **Precisa de:** Keycloak (URL do realm e JWKS).
- **Compatibilidade:** Bun, ESM; usa `jose`.
- **Usado por:** `transportada`, `@adatechnology/cryptography`

### @adatechnology/cryptography
- **Versão:** `0.3.0` · `packages/backend/cryptography`
- **Para quê:** Um lugar só para o que os produtos fazem com chave, começando por tokens. A troca de algoritmo (RS256/HS256 → EdDSA hoje, ML-DSA até 2030) vira configuração.
- **O que você ganha:**
  - `createTokenSigner`: emite com uma chave ativa (`EdDSA` ou `HS256`), sempre com `kid` no cabeçalho, `iss`/`aud` opcionais, `jti`, e recusa claim que o emissor controla
  - `createTokenVerifier`: lista fechada de algoritmos, chaves locais por `kid` e JWKS remota (Keycloak) juntas; `kid` de outro algoritmo é recusado (confusão de algoritmo); `keyIdForTokensWithoutKeyId` aceita o HS256 antigo sem `kid` só durante a convivência
  - resultado `authenticated | rejected(code) | unavailable`: JWKS fora do ar nunca vira "inválido"
  - `generateTokenKeyPair` gera o par Ed25519 no formato das variáveis (PKCS#8 e SPKI em base64)
  - `createSecrets` (0.2.0): `seal`/`open` no envelope atual do `secret-envelope` (AES-256-GCM com `keyId` e AAD) e `openLegacy` que SÓ LÊ os formatos antigos (`infra-secret-v1` do `infra-module`, `scrypt-aes-gcm` do `SecretCipher` do comandada) para reler e regravar
  - `createPasswords` (0.2.0): argon2id pelo `Bun.password` (padrão 64 MiB e 2 passagens, piso da OWASP), `verify` devolve `{ valid, needsRehash }`: hash mais fraco que a configuração, bcrypt ou argon2i/d pedem rehash, hash mais forte nunca é rebaixado, hash corrompido é `valid: false` (nunca 500)
  - ML-DSA (0.3.0): `ML-DSA-44/65/87` (FIPS 204, RFC 9964) por `kid`, ao lado do EdDSA, só com chave local; `generateTokenKeyPair({ algorithm: 'ML-DSA-65' })` e `isTokenAlgorithmAvailable`. Precisa de Bun 1.4+ ou Node 24.7+ (no Bun 1.3 recusa com erro de configuração); token de ~4,5 KB não cabe em cookie
  - `createCryptography({ tokens: { sign, verify }, secrets: { keyRing, legacy }, passwords })` junta as capacidades
- **Entradas:** `src/index.ts`
- **Precisa de:** nada para chave local; Keycloak (JWKS, `issuer`, `audience`) para a remota.
- **Compatibilidade:** Bun, ESM; usa `jose`, `@adatechnology/keycloak-jwt` e `@adatechnology/secret-envelope`.
- **Usado por:** ainda nenhum (próximos: api-ada, comandada, reservada, financing-chatbot)

### @adatechnology/keycloak-admin
- **Versão:** `1.0.1` · `packages/backend/keycloak-admin`
- **Para quê:** Cliente da Admin API do Keycloak autenticado como service account (`client_credentials`).
- **O que você ganha:**
  - `createKeycloakAdminClient`: gestão de usuários e atributos (inclui foto de perfil), sem usar senha de administrador
- **Entradas:** `src/index.ts`
- **Precisa de:** Client confidencial com `manage-users` no realm. Peers: `zod`.
- **Compatibilidade:** Qualquer runtime com `fetch`; peer `zod`.
- **Usado por:** `transportada`

### @adatechnology/identity-reconciliation
- **Versão:** `0.1.0` · `packages/backend/identity-reconciliation`
- **Para quê:** Regras puras para casar a base de usuários do produto com o realm do provedor de identidade.
- **O que você ganha:**
  - `reconcileIdentities`, `summarizeReconciliation`, `partitionByExistence` (por documento e e-mail)
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma (puro).
- **Compatibilidade:** Isomórfico.
- **Usado por:** `transportada`

### @adatechnology/secret-envelope
- **Versão:** `0.1.0` · `packages/backend/secret-envelope`
- **Para quê:** Envelope autenticado e versionado para segredos (AES-256-GCM via Web Crypto).
- **O que você ganha:**
  - `createSecretEnvelopeProvider`: cifra e decifra com AAD obrigatório e id de chave
- **Entradas:** `src/index.ts`
- **Precisa de:** Chave de 32 bytes fornecida pelo host.
- **Compatibilidade:** Bun (Web Crypto).
- **Usado por:** `transportada`

### @adatechnology/auth-keycloak
- **Versão:** `1.0.0` · `packages/backend/auth-keycloak`
- **Para quê:** Verificação de JWT do Keycloak com JWKS em cache e middleware HTTP, sem NestJS.
- **O que você ganha:**
  - `verifyToken`, `createKeycloakMiddleware`, `getRequestUser`
- **Entradas:** `src/index.ts`
- **Precisa de:** Keycloak; peer `@adatechnology/logger`. Peers: `@adatechnology/logger`.
- **Compatibilidade:** Bun, Node e uWebSockets.js. Para Bun novo, `keycloak-jwt` é a verificação estrita.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/nestjs-auth-keycloak
- **Versão:** `0.1.25` · `packages/backend/nestjs-auth-keycloak`
- **Para quê:** Módulo NestJS de autenticação Keycloak: cliente de token, guards e decorators de papel.
- **O que você ganha:**
  - `KeycloakModule.forRoot`, `BearerTokenGuard` (introspecção), `RolesGuard`, `Roles`, `B2BGuard`, `B2CGuard`, `AuthUser`
- **Entradas:** `src/index.ts`
- **Precisa de:** Keycloak; depende de `nestjs-http-client`, `nestjs-cache` e `nestjs-logger`. Peers: `@nestjs/common`, `@nestjs/core`.
- **Compatibilidade:** NestJS (peers `@nestjs/common`, `@nestjs/core`).
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** O README cita nomes antigos de pacote nos imports: confira os nomes reais no `package.json`.

### @adatechnology/nestjs-keycloak-admin
- **Versão:** `0.1.23` · `packages/backend/nestjs-keycloak-admin`
- **Para quê:** Cliente NestJS da Admin API do Keycloak (autentica como usuário administrador do realm `master`).
- **O que você ganha:**
  - `KeycloakAdminModule`, `KeycloakAdminClient`
- **Entradas:** `src/index.ts`
- **Precisa de:** Keycloak; `nestjs-http-client`. Peers: `@nestjs/common`, `@nestjs/core`.
- **Compatibilidade:** NestJS. Para service account sem senha de administrador, use `keycloak-admin`.
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** Sem README.

## Cadastros, catálogo e produtos

### @adatechnology/customer-contracts
- **Versão:** `0.1.1` · `packages/backend/customer-contracts`
- **Para quê:** Contratos do cadastro de clientes: tipos, schemas, erros e portas.
- **O que você ganha:**
  - Catálogo de campos declarável pelo produto; tipos de cliente, endereço e documento
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico.
- **Usado por:** `quickcart`, `supermercado-noemia`, `entrelacos`
- **Atenção / não verificado:** Sem README.

### @adatechnology/customer-module
- **Versão:** `0.1.2` · `packages/backend/customer-module` · subpaths: `./schema`
- **Para quê:** Cadastro de clientes com banco, catálogo de campos declarado pelo produto, endereços e documento.
- **O que você ganha:**
  - CRUD de cliente (`CreateCustomerUseCase`, `UpdateCustomerUseCase`); busca por telefone e documento (`UpsertByPhoneUseCase`, `FindByDocumentUseCase`, `SetWhatsAppPhoneUseCase`)
  - Campos customizados validados contra o catálogo, com checagem de mudança destrutiva (`assertCatalogChangeIsSafe`)
  - Endereços (`AddAddressUseCase`) e configurações (`GetSettingsUseCase`)
  - Rotas por `createCustomerRoutes` e `module-http`
- **Entradas:** `createCustomerModule` em `src/CustomerModule.ts`; `createCustomerRoutes`; `runCustomerMigrations`; `./schema`
- **Precisa de:** PostgreSQL (Drizzle). Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <2`; schema `customer`; migrations com journal.
- **Usado por:** `quickcart`, `supermercado-noemia`, `entrelacos`
- **Atenção / não verificado:** Sem README.

### @adatechnology/customers-ui
- **Versão:** `0.1.0` · `packages/frontend/customers-ui`
- **Para quê:** Lista, ficha e configuração do catálogo de campos do cadastro de clientes, com API injetada.
- **O que você ganha:**
  - `CustomerList`, `CustomerDetail`, `CustomerSettingsPage`, `CustomersProvider`
  - `BrazilianDocumentInput`: um campo só para CPF ou CNPJ (inclusive alfanumérico); a máscara muda ao digitar o 12º caractere, `aria-invalid` quando o documento completo não fecha o dígito, `onValueChange` entrega o valor sem máscara
- **Entradas:** `src/index.ts`
- **Precisa de:** API compatível com `customer-module`; `@adatechnology/document-intake` (dependência). O campo de documento não precisa da API. Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** `quickcart`, `entrelacos`, `supermercado-noemia`
- **Atenção / não verificado:** Sem README.

### @adatechnology/catalog-contracts
- **Versão:** `0.1.0` · `packages/backend/catalog-contracts`
- **Para quê:** Contratos do trio de catálogo: produto, catálogo, seção, schemas, eventos e portas.
- **O que você ganha:**
  - **Quem pode pedir:** `attributes.orderEligibility` (`ProductOrderEligibility`: `minimumAge` inteiro 0–21 ou `null`, `audience` `everyone`|`staying_guests`), validado nos schemas de criar/atualizar produto (`productOrderEligibilitySchema`, `ORDER_AUDIENCE`). Sem migration; o módulo guarda e devolve, quem aplica a regra no pedido é o host
  - Dinheiro em centavos inteiros; portas `MetaCatalogSyncPort`, `ProductImageStoragePort`, `ProductSuggestionPort`; erros com status estável
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico.
- **Usado por:** `ada-technology`

### @adatechnology/catalog-module
- **Versão:** `0.3.0` · `packages/backend/catalog-module` · subpaths: `./http/fetch`, `./http/uws`, `./openapi`
- **Para quê:** Catálogo, cardápio e produtos com banco: CRUD, seções, estoque atômico, importação em lote e publicação opcional na Meta Commerce.
- **O que você ganha:**
  - CRUD de produtos, catálogos e seções; baixa de estoque atômica; importação em lote (`POST /products/bulk-import`)
  - Identificar produto por foto (`IdentifyProductByImageUseCase`, embeddings em `productEmbeddings`) junto de `product-vision-provider`
  - Publicação na Meta desligada por padrão (porta `MetaCatalogSyncPort`)
  - Rotas por `createCatalogRoutes`; adaptadores `./http/fetch`, `./http/uws` e OpenAPI em `./openapi`. **Escopos exigidos:** `catalog:read` (ou `catalog:write`) nas leituras e `catalog:write` nas mutações (`CATALOG_SCOPE`; vocabulário do host via `scopes`)
  - Listagem pronta para a tela: produto traz `catalogName`, catálogo traz `productCount`; `GET /catalogs/:id`. O `products-ui` lê direto com `createCatalogModuleProductsApi`
  - `GET /products` filtra e ordena no servidor: `catalogIds`/`sectionIds` (lista separada por vírgula; `none` = sem vínculo), `priceOnRequest`, `active`, `sortBy` (`name|price|catalog|section|active|sortOrder`) e `sortDirection`; produto traz `sectionName`. Sem esses parâmetros a ordem é a de exibição, como antes
- **Entradas:** `createCatalogModule` em `src/CatalogModule.ts`; `createCatalogRoutes`; `runCatalogMigrations`, `runCatalogVisionMigrations`
- **Precisa de:** PostgreSQL (Drizzle). A busca por foto exige a extensão `vector` no banco (migration de visão com journal próprio). Imagens por `catalog-image-storage-provider`. Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <1` (não aceita 1.x); schema `catalog`; migrations com journal, mais um conjunto separado para visão.
- **Usado por:** `ada-technology`

### @adatechnology/catalog-image-storage-provider
- **Versão:** `0.1.2` · `packages/backend/catalog-image-storage-provider`
- **Para quê:** Armazenamento de imagem de produto do `catalog-module` em bucket S3-compatível.
- **O que você ganha:**
  - `createS3ProductImageStorage` (implementa `ProductImageStoragePort`)
- **Entradas:** `src/index.ts`
- **Precisa de:** Bucket S3-compatível (via `object-storage-provider`).
- **Compatibilidade:** Bun/Node.
- **Usado por:** `ada-technology`
- **Atenção / não verificado:** Sem README.

### @adatechnology/product-vision-provider
- **Versão:** `0.2.0` · `packages/backend/product-vision-provider` · subpaths: `./barcode`, `./clip-local`, `./vlm-ollama`
- **Para quê:** Identifica produto por foto: leitor de código de barras (WASM) e embedding CLIP (ONNX), locais e encadeáveis.
- **O que você ganha:**
  - `createVisionChain` com os engines `./barcode`, `./clip-local` e `./vlm-ollama`
- **Entradas:** `src/index.ts`
- **Precisa de:** Peers opcionais `@undecaf/zbar-wasm` e `@huggingface/transformers`; Ollama só no engine `vlm-ollama`. Peers: `@huggingface/transformers`, `@undecaf/zbar-wasm`.
- **Compatibilidade:** Bun/Node.
- **Usado por:** `quickcart`, `supermercado-noemia`

### @adatechnology/meta-catalog-provider
- **Versão:** `0.2.1` · `packages/backend/meta-catalog-provider`
- **Para quê:** Cliente da Meta Commerce Catalog API: catálogos, produtos e conjuntos de produtos.
- **O que você ganha:**
  - `MetaCatalogProvider`: `createProduct`, `updateProduct`, `getProduct`, `deleteProduct`, conjuntos de produtos, `listCatalogs`, `createCatalog`, `linkCatalogToWaba`
- **Entradas:** `MetaCatalogProvider` em `src/MetaCatalogProvider.ts`
- **Precisa de:** Token e id de catálogo da Meta.
- **Compatibilidade:** Bun/Node.
- **Usado por:** `ada-technology`, `financing-chatbot`
- **Atenção / não verificado:** Sem README.

### @adatechnology/products-ui
- **Versão:** `0.3.0` · `packages/frontend/products-ui`
- **Para quê:** Gestão de produtos e catálogos com API injetada.
- **O que você ganha:**
  - `ProductsWorkspace`, `ProductList`, `ProductForm`, `CatalogList`, `BulkImport`, `ImageUpload` (com recorte de fundo)
  - **Quem pode pedir (opt-in):** campo `PRODUCT_OPTIONAL_FIELD.ORDER_ELIGIBILITY` liga a seção "Quem pode pedir" no `ProductForm` (idade mínima 0–21 com atalho "18", público Todos / Só hóspedes com estadia ativa), gravada em `attributes.orderEligibility`; textos em `config.orderEligibilityLabels`
  - **API pronta para o `catalog-module`:** `createCatalogModuleProductsApi({ baseUrl, getHeaders })` implementa `ProductsApi` sobre as rotas do módulo (envelope, paginação, importação CSV com `parseBulkImportCsv`, erro `CatalogModuleApiError`)
  - **Lista em tabela (opt-in):** `<ProductsWorkspace listing={{}} />` liga busca no servidor, filtros de seleção múltipla (catálogo, seção, disponibilidade, preço sob consulta), colunas ordenáveis, zebra, seleção com ações em lote (ativar/desativar, mover de catálogo, excluir com confirmação), paginação com itens por página, total de resultados e cartões no celular. O host injeta `renderSelect`/`renderMultiSelect` (o `Select` do design system dele), `renderExport` (menu de exportação) e guarda o estado na URL com `parseProductsListQuery`/`serializeProductsListQuery`
- **Entradas:** `src/index.ts`
- **Precisa de:** API compatível com `catalog-module`. Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** `ada-technology`, `comandada`

### @adatechnology/image-cutout
- **Versão:** `0.1.0` · `packages/frontend/image-cutout`
- **Para quê:** Recorte de fundo de imagem no navegador (U²-Net sobre onnxruntime-web), sem CDN.
- **O que você ganha:**
  - `removeBackground`, `useBackgroundRemoval`, preenchimento de cor de fundo
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma no servidor; o modelo roda no navegador. Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** `ada-technology`, `transportada`
- **Atenção / não verificado:** Sem README.

### @adatechnology/image-editor-ui
- **Versão:** `0.1.0` · `packages/frontend/image-editor-ui`
- **Para quê:** Editor de foto no navegador (canvas, sem dependências) que devolve o `Blob` editado e os metadados da edição, para o host guardar versões e manter a original.
- **O que você ganha:**
  - `ImageEditor`: recorte por formato (capa 16:9, galeria 3:2, quadrado, livre), girar, espelhar, zoom, brilho e contraste, ponto de foco, texto alternativo; teclado, toque e pinça; sem controle nativo
  - `focalPointToObjectPosition` para o `object-position` do site; rótulos `imageEditorLabelsPtBr`/`En`; tema por `--aie-*`
- **Entradas:** `src/index.ts`, `styles.css`
- **Precisa de:** Nenhuma no servidor; o host guarda as versões. Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** `reservada`

### @adatechnology/site-preview-ui
- **Versão:** `0.0.0` (primeira publicação pelo changeset) · `packages/frontend/site-preview-ui` · subpaths: `./guest`, `./styles.css`
- **Para quê:** Prévia ao vivo do site dentro do painel que o edita, sem reimplementar o iframe, o zoom nem o protocolo de rolagem.
- **O que você ganha:**
  - Painel (host): `SitePreview` (iframe em escala, seletor Computador/Tablet/Celular, zoom, "Ajustar", mão, Expandir lado a lado, tela cheia com foco preso, coluna fixa `spv-sticky`) ou, para desenhar a própria moldura, `useSitePreviewChannel` (envio do rascunho com debounce, foco, recarga de dados e rolagem guardada), `usePreviewPan`, `computePreviewScale`
  - Site (guest, sem React): `createPreviewGuest` registra as seções por `data-preview-field="chave"` (ou `registerSection`), destaca a seção em edição e rola até ela só se não estiver inteira na janela, devolve a rolagem depois de recarregar e entrega o rascunho (`onState`) e o pedido de recarga (`onRefresh`); fora de um iframe não faz nada
  - Painel e site em endereços diferentes (`painel.<zona>` e `<zona>`): `frameOrigin` no painel e `hostOrigins` no site; sem eles, só o mesmo domínio
  - Protocolo versionado (`parseHostMessage`, `parseGuestMessage`): só mensagens de origem permitida e do canal; formato inválido é descartado
  - Tema por `--spv-*`; rótulos `sitePreviewLabelsPtBr`/`En`; tooltip da casa por `renderTooltip`
- **Entradas:** `src/index.ts` (host), `src/guest/index.ts` (site), `styles.css`
- **Precisa de:** Nenhuma no servidor. O site precisa servir uma rota de prévia (ex.: `/?preview=1`); em outro domínio, liberar o painel em `frame-ancestors`. Peers: `react`, `react-dom` (opcionais: o subpath `./guest` não usa React).
- **Compatibilidade:** React 18+; navegadores com `MutationObserver` e `sessionStorage` opcional.
- **Usado por:** `reservada` (hoje com a cópia local de mesma API em `apps/frontend-panel/src/ui/sitePreview` e `apps/frontend-site/src/preview/sdk`, até a publicação)

### @adatechnology/document-intake
- **Versão:** `0.1.0` · `packages/frontend/document-intake`
- **Para quê:** Leitura de documentos brasileiros no navegador (CRLV, CNH, CCMEI) por camada de texto do PDF e OCR.
- **O que você ganha:**
  - `readCrlv`, `extractCnhFields`, `readCcmei`; validadores (`isValidCpf`, `isValidCnpj`, `isValidPlate`, `isValidRenavam`)
  - **Documento brasileiro (puro, também serve no servidor):** `detectBrazilianDocumentKind` (CPF de 11 dígitos ou CNPJ de 14, inclusive o alfanumérico), `isValidBrazilianDocument` (dígitos verificadores; recusa repetidos), `formatBrazilianDocument` (`000.000.000-00` / `00.000.000/0000-00`), `maskBrazilianDocumentInput` (máscara progressiva para um campo só), `maskBrazilianDocumentForDisplay` (`•••.•••.•47-25`, últimos N visíveis), `normalizeBrazilianDocument` (tira só a máscara, nunca a letra)
  - `normalizePersonName`: apara e colapsa espaços, caixa de título, partículas `da de do das dos e` em minúscula (menos na primeira palavra), `D'Ávila`, `Ana-Maria`
  - `createTesseractOcrClient` como reserva
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma no servidor.
- **Compatibilidade:** Navegador; as funções de documento e de nome são puras e rodam em Bun/Node.
- **Usado por:** `transportada`
- **Atenção / não verificado:** Sem descrição no `package.json`.

### @adatechnology/recommendation-contracts
- **Versão:** `0.2.0` · `packages/backend/recommendation-contracts`
- **Para quê:** Contratos do trio de recomendações (patrocinadas e curadas).
- **O que você ganha:**
  - Tipos, schemas, erros e portas
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico.
- **Usado por:** `entrelacos`
- **Atenção / não verificado:** Sem README.

### @adatechnology/recommendation-module
- **Versão:** `0.2.0` · `packages/backend/recommendation-module` · subpaths: `./schema`
- **Para quê:** Recomendações de qualquer tipo (lugar, evento, produto, serviço, conteúdo), patrocinadas ou da curadoria, com campanhas, posicionamentos e métricas.
- **O que você ganha:**
  - Itens com campos comuns e atributos do tipo declarados pelo produto
  - Campanhas, posicionamentos e estatística de impressão e clique
- **Entradas:** `createRecommendationModule` em `src/RecommendationModule.ts`; `runRecommendationMigrations`; `./schema`
- **Precisa de:** PostgreSQL (Drizzle). Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <2`; schema `recommendation`.
- **Usado por:** `entrelacos`

### @adatechnology/recommendations-ui
- **Versão:** `0.2.0` · `packages/frontend/recommendations-ui`
- **Para quê:** Feed de recomendações com rótulo de patrocinado e rastreio, e administração de itens, campanhas e métricas.
- **O que você ganha:**
  - `RecommendationFeed`, `RecommendationCard`, `RecommendationAdmin`, `createFetchRecommendationsApi`
- **Entradas:** `src/index.ts`
- **Precisa de:** API compatível com `recommendation-module`. Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** `entrelacos`
- **Atenção / não verificado:** Sem README.

## Agenda e reservas

### @adatechnology/scheduling-contracts
- **Versão:** `0.1.0` · `packages/backend/scheduling-contracts`
- **Para quê:** Contratos do trio de agendamento: recursos, serviços, reservas, disponibilidade, eventos e portas.
- **O que você ganha:**
  - Portas `VideoMeetingPort` e `CalendarSyncPort`
  - Porta `ChannelSyncPort` (channel manager): inventário por dia (`ChannelDayInventory`: livres, fechado, diária em centavos, estadia mín./máx., sem entrada/sem saída), reservas dos portais sem dado pessoal (`ChannelBooking`), webhook como aviso, erros `ChannelSyncError` com `isTemporary` e `ChannelSyncRateLimitedError`
  - Sete eventos de ciclo de vida e hooks opcionais para regra comercial
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico.
- **Usado por:** `ada-technology`, `comandada`

### @adatechnology/channel-sync-module
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0` pelo changeset) · `packages/backend/channel-sync-module`
- **Para quê:** Parte genérica da sincronização com channel manager, sem fornecedor. O produto informa as estadias que vende (uma por dia de entrada, com o total); o módulo devolve o inventário por dia do `ChannelSyncPort`.
- **O que você ganha:**
  - `buildChannelInventory`: diária = total da menor estadia que cobre a noite ÷ noites; estadia mínima/máxima por entrada; sem entrada, sem saída (inclui folga de saída) e fechado; unidades livres por noite
  - `priceMismatches`: entradas cujo total no portal difere do preço do produto (mostrar à equipe antes de ligar o canal)
- **Entradas:** `buildChannelInventory` em `src/buildChannelInventory.ts`
- **Precisa de:** Nenhuma (funções puras). Fila, webhook e reconciliação entram nas próximas versões.
- **Compatibilidade:** Isomórfico.
- **Usado por:** nenhum ainda (previsto: `reservada`).

### @adatechnology/beds24-channel-provider
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0` pelo changeset) · `packages/backend/beds24-channel-provider`
- **Para quê:** Channel manager pela API V2 da Beds24, atrás do `ChannelSyncPort`. A Beds24 já é parceira do Booking.com, Airbnb e Expedia e tem conexão bidirecional com a Despegar/Decolar.
- **O que você ganha:**
  - `pushInventory`: junta dias iguais em faixas (`from`–`to`) e grava `numAvail`, `override` (fechado, sem entrada, sem saída), diária num dos 16 preços e estadia mín./máx.; devolve aceitos, recusados e a cota que sobrou
  - `listBookingsModifiedSince` (reconciliação, inclui cancelados e bloqueios) e `getBooking`, sem nenhum campo pessoal do hóspede
  - `handleBookingWebhook`: confere o segredo (cabeçalho `x-beds24-webhook-secret` ou `?secret=`, tempo constante, fail-closed) e relê a reserva na API: a Beds24 não assina o webhook
  - Credencial de organização do Marketplace (um token da Ada para todo cliente que ativou) ou refresh token por conta; token de 24 h renovado sozinho, com cache opcional (`Beds24TokenCachePort`)
  - Erros classificados: credencial (permanente), cota de 100 créditos/5 min (`ChannelSyncRateLimitedError` com `retryAfterSeconds`), fora do ar (temporário), dado recusado (permanente)
- **Entradas:** `createBeds24ChannelProvider` em `src/Beds24ChannelProvider.ts`
- **Precisa de:** conta Beds24 do cliente com os portais conectados e preço diário configurado; fila do host (`job-queue-module`) para coalescer e espaçar os envios.
- **Compatibilidade:** Node e Bun (usa `node:crypto`).
- **Limites da Beds24 (dez/2026):** sem sandbox; regra de preço não se cria pela API; webhook chega com ~1 min de atraso; Decolar importa reservas em ~15 min e não aceita "fechado para entrada/saída".
- **Usado por:** nenhum ainda (previsto: `reservada`).

### @adatechnology/scheduling-module
- **Versão:** `0.1.1` · `packages/backend/scheduling-module` · subpaths: `./http/fetch`, `./http/uws`, `./openapi`
- **Para quê:** Agendamento de serviços e recursos com banco: disponibilidade, exceções, reservas com remarcação, confirmação e lembretes.
- **O que você ganha:**
  - CRUD de recursos e serviços, grades e exceções de disponibilidade, reserva, remarcação e cancelamento
  - Sobreposição de horários bloqueada por constraint `EXCLUDE` do PostgreSQL
  - Lembretes por cron (`createSchedulingSchedules`)
  - Vídeo e sincronização de calendário opcionais por porta (providers de calendário abaixo)
  - Rotas com paridade `fetch` e uWebSockets, e OpenAPI
- **Entradas:** `createSchedulingModule` em `src/SchedulingModule.ts`; `runSchedulingMigrations`; `./http/fetch`, `./http/uws`, `./openapi`
- **Precisa de:** PostgreSQL com extensão `btree_gist`; agendador do host para o cron. Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <1` (não aceita 1.x); schema `scheduling`; migrations com journal.
- **Usado por:** `ada-technology`, `comandada`

### @adatechnology/scheduling-ui
- **Versão:** `0.1.0` · `packages/frontend/scheduling-ui`
- **Para quê:** Agenda, reservas, recursos, serviços e disponibilidade, com API injetada.
- **O que você ganha:**
  - `SchedulingWorkspace` com cinco áreas, provider e hooks headless, textos em pt-BR
- **Entradas:** `src/index.ts`
- **Precisa de:** API compatível com `scheduling-module` (`SchedulingApi`). Peers: `@tanstack/react-query`, `react`, `react-dom`.
- **Compatibilidade:** React 18+, peer `@tanstack/react-query`.
- **Usado por:** `ada-technology`

### @adatechnology/resource-timeline-ui
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/frontend/resource-timeline-ui` · subpath: `./styles.css`
- **Para quê:** Linha do tempo de recursos (linhas) x dias (colunas) com barras para reservas e bloqueios; dados injetados, sem `fetch`.
- **O que você ganha:**
  - `ResourceTimeline`: visão mês/semana (controle segmentado), anterior/próximo/hoje, coluna e cabeçalho fixos, rolagem horizontal só dentro da grade, barras sobrepostas em faixas, legenda por status, marcadores de dia (feriado, fechado), item provisório e contagem regressiva (`countdownUntil`)
  - Itens são botões com nome acessível (rótulo, datas, status) e dica no mouse, no foco e no toque; `onItemClick`, `onCellClick(resourceId, date)` (setas movem o foco entre células), `onRangeChange` para o host buscar o período
  - Celular (< 640 px): lista por dia com cartões e pílulas
  - Datas só-data (`YYYY-MM-DD`, `end` exclusivo), sem fuso e sem horário de verão; funções puras testadas (`clipItem`, `assignLanes`, `buildRows`, `buildDayList`)
  - Cor por status via classe do host (`--rtl-status-color`), tema por `--rtl-*` sem hex; textos pt-BR/en com `messages`
- **Entradas:** `src/index.ts`
- **Precisa de:** nada além de `resources`, `items` e `statuses`. Peers: `react`, `react-dom`.
- **Usado por:** nenhum ainda.

### @adatechnology/web-booking-widget
- **Versão:** `0.1.0` · `packages/frontend/web-booking-widget`
- **Para quê:** Agendamento de serviço como Web Component (`<ada-booking-widget>`).
- **O que você ganha:**
  - Fluxo de reserva em passos para página externa; tema por atributo `theme`
- **Entradas:** `AdaBookingWidget`, `registerAdaBookingWidget` em `src/index.ts`
- **Precisa de:** API do produto hospedeiro (atributo `api-base`).
- **Compatibilidade:** Qualquer página; sem framework.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/google-calendar-provider
- **Versão:** `0.1.0` · `packages/backend/google-calendar-provider`
- **Para quê:** `CalendarSyncPort` sobre a Google Calendar API v3.
- **O que você ganha:**
  - `createGoogleCalendarProvider`
- **Entradas:** `src/index.ts`
- **Precisa de:** Credenciais OAuth do Google.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** Sem README.

### @adatechnology/microsoft-calendar-provider
- **Versão:** `0.1.0` · `packages/backend/microsoft-calendar-provider`
- **Para quê:** `CalendarSyncPort` sobre a Microsoft Graph API.
- **O que você ganha:**
  - `createMicrosoftCalendarProvider`
- **Entradas:** `src/index.ts`
- **Precisa de:** Credenciais Microsoft.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** Sem README.

### @adatechnology/caldav-calendar-provider
- **Versão:** `0.1.0` · `packages/backend/caldav-calendar-provider`
- **Para quê:** `CalendarSyncPort` sobre CalDAV (iCloud e servidores genéricos).
- **O que você ganha:**
  - `createCaldavCalendarProvider`
- **Entradas:** `src/index.ts`
- **Precisa de:** Servidor CalDAV.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** Sem README.

## Pagamentos, delivery e financeiro

### @adatechnology/payment-contracts
- **Versão:** `0.4.0` · `packages/backend/payment-contracts`
- **Para quê:** Contratos de pagamentos e assinaturas: tipos, máquina de estados da assinatura, porta do provedor e erros.
- **O que você ganha:**
  - Porta de provedor de pagamento, cobranças e eventos normalizados
  - Cobrança `embedded` (pagamento no componente do provedor dentro da página do host: `Charge.embedded.clientSecret`, nunca guardado), `resumeCharge?` + `supportsResume`, endereço do pagador (`ChargePayer.address`) para boleto
  - DTOs HTTP das cobranças (`ChargeDto`, `RefundDto`, `ChargeWithRefundsDto`, datas ISO, sem campos internos) e constantes `CHARGE_RECORD_KIND`, `CHARGE_RECORD_STATUS`, `REFUND_RECORD_STATUS`
  - **Cartão no app e cartão salvo**: `CardPaymentPort` (`tokenizeCard`, `chargeCard` com `CardSource` = cartão digitado ou token, salvo ou gerado no navegador), guard `supportsCardPayments`; **cartão salvo com o cartão digitado no elemento do provedor** (o número nunca chega ao host): `EmbeddedSavedCardPort` (`prepareCardSaving`, `savedCardOf`, `payWithSavedCard`, `forgetSavedCard`) e guard `supportsEmbeddedSavedCards`; `CardToken` (token, bandeira, 4 últimos, validade, cliente do provedor), `CARD_BRAND`, erros `CardRefusedError` (402, `buyerMessage` sem números) e `SavedCardNotFoundError` (404). Independente de provedor: Asaas hoje, outro amanhã com a mesma tela
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico.
- **Usado por:** `comandada`
- **Atenção / não verificado:** Sem README.

### @adatechnology/payment-module
- **Versão:** `0.2.2` · `packages/backend/payment-module` · subpaths: `./schema`, `./testing`
- **Para quê:** Pagamentos e assinaturas com banco: webhook idempotente, plano da pessoa, checkout, cancelamento e rotas.
- **O que você ganha:**
  - **Cartões salvos** (`createSavedCardsModule`, `DrizzleSavedCardStore`, tabela `payment.saved_cards`, `createInMemorySavedCardStore` em `./testing`): `saveCard` (sem duplicar o mesmo cartão; o primeiro vira padrão; máximo por pessoa), `listCards` (padrão primeiro, `isExpired`, filtro por provedor, nunca o token), `setDefaultCard`, `removeCard` (apaga o token, promove outro padrão), `resolveCardSource` (token aberto para `chargeCard`; vencido ou de outra pessoa = 404) e `markCardUsed`; `tokenCipher` opcional do host sela o token no banco
  - `createPaymentModule` com planos e ofertas; `createPaymentRoutes`
  - Webhook idempotente e entitlements
  - Provedores plugáveis (README mostra Hotmart; `mercadopago-payment-provider` segue o mesmo contrato)
  - **Cobranças avulsas** (`createChargeModule`): criação idempotente e serializada por chave, registro de balcão, caução, estorno proposta → aprovada → enviada (com `outcome_unknown` e reconciliação), webhook idempotente processado na `job-queue-module`, status que só avança e ganchos `onChargeApproved/Failed/Refunded/Authorized`; credencial por empresa via `resolveProvider`; rotas de leitura entregam DTO (`toChargeDto`/`toRefundDto`), sem `tenantKey`, chaves de idempotência nem ids do provedor
- **Entradas:** `createPaymentModule` em `src/PaymentModule.ts`; `createChargeModule` em `src/charges/ChargeModule.ts`; `createChargeRoutes`; `runPaymentMigrations`; `./schema`, `./testing`
- **Precisa de:** PostgreSQL (Drizzle); provedor de pagamento injetado (cobrança avulsa: `ChargeProviderPort`, ex.: `asaas-payment-provider`); opcional `job-queue-module` para o webhook. Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <2`; schema `payment`.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/payments-ui
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/frontend/payments-ui` · subpath: `./styles.css`
- **Para quê:** Telas de cobrança avulsa com API injetada, sobre o `payment-module`.
- **O que você ganha:**
  - `ChargesTable`: busca, filtros, colunas ordenáveis, seleção com ações em massa, total, paginação e exportação; cartões no celular
  - `ChargeDetail`: Pix (QR e copia-e-cola), link de cartão, boleto, balcão com comprovante, linha do tempo e estornos (propor, aprovar por outra pessoa, enviar, reconciliar)
  - `WebhookEventsPanel` (reprocesso por item e em massa), `PayerPaymentCard` (prazo, "venceu" sozinho), `ProviderConnectionForm` (segredo nunca volta preenchido)
  - Método ausente na API = botão ausente; textos por `messages` (pt-BR padrão, `en`); `renderSelect` para o design system; tema por `--apy-*`
  - Headless: `useChargeList`, `useWebhookEventList`, `useBulkRun`, regras de estorno e formatação
- **Entradas:** `src/index.ts`
- **Precisa de:** API compatível com `payment-module` (interface `PaymentsAdminApi`). Peers: `react`, `react-dom`.
- **Usado por:** nenhum ainda.

### @adatechnology/mercadopago-payment-provider
- **Versão:** `0.2.0` · `packages/backend/mercadopago-payment-provider`
- **Para quê:** Plugin Mercado Pago: Pix, link de cartão, webhook assinado e estorno.
- **O que você ganha:**
  - `createMercadoPagoPaymentProvider`: `createCharge` (Pix com copia-e-cola, `payment_link`), `refundCharge`, webhook com `x-signature`
- **Entradas:** `src/index.ts`
- **Precisa de:** Access token da conta recebedora (uma instância por conta).
- **Compatibilidade:** Bun/Node.
- **Usado por:** `comandada`

### @adatechnology/asaas-payment-provider
- **Versão:** `0.1.0` · `packages/backend/asaas-payment-provider`
- **Para quê:** Plugin Asaas (API v3): Pix, boleto, link de cartão parcelado, estorno, pré-autorização e webhook com token.
- **O que você ganha:**
  - `createAsaasPaymentProvider`: `createCharge` (`pix`, `boleto`, `payment_link` com `maxInstallments`), `refundCharge` (parcial), `preAuthorize`/`captureCharge`, `cancelCharge`
  - Webhook `asaas-access-token` fail-closed, evento normalizado; erros `AsaasTemporaryError`/`AsaasPermanentError`
  - Cartão digitado no app (`chargeCard`, à vista ou parcelado, sem ir à página do Asaas) e cartão salvo (`tokenizeCard`, `chargeCard` com `{ kind: 'token' }`); recusa vira `CardRefusedError`; procura pela chave antes de criar (não cobra duas vezes); `cardBrandOf`
- **Entradas:** `src/index.ts`
- **Precisa de:** Chave de API da conta recebedora; para salvar cartão em produção, a tokenização liberada pelo Asaas na conta e token do webhook (uma instância por conta).
- **Compatibilidade:** Bun/Node.
- **Usado por:** `reservada`

### @adatechnology/stripe-payment-provider
- **Versão:** `0.3.0` · `packages/backend/stripe-payment-provider`
- **Para quê:** Plugin Stripe: cartão, Apple Pay e Google Pay pelo Payment Element (o número do cartão vai do navegador direto à Stripe), Pix, boleto, caução e estorno, com o webhook assinado relido na API.
- **O que você ganha:**
  - `createStripePaymentProvider`: `createCharge` (`embedded` devolve `clientSecret`; `pix` com copia-e-cola; `boleto` com linha digitável e PDF), `resumeCharge`, `cancelCharge`, `refundCharge` (parcial), `preAuthorize`/`captureCharge` (caução com `pm_...` do navegador)
  - Webhook `Stripe-Signature` (HMAC sobre o corpo cru, tolerância de 5 min, vários `v1`), estado lido em `GET /v1/payment_intents/:id`; `eventId` = `<intent>:<estado>`; aviso de outro modo (teste × produção) ignorado
  - `getPaymentDetails`: estado, recebido, estornado, contestação, meio (carteira/crédito/débito/Pix/boleto) e bruto/taxa/líquido/data do repasse, para conferir aviso e fechar o caixa
  - **Cartão salvo** (`EmbeddedSavedCardPort` do contracts): `prepareCardSaving` (cliente da Stripe sem dado pessoal + `setup_future_usage` na intenção aberta; o navegador chama `elements.fetchUpdates()`), `savedCardOf` (token `pm_...`, bandeira com Elo/Hipercard por `display_brand`, final e validade, só se a cobrança foi marcada e paga), `payWithSavedCard` (confirma a mesma intenção; 3DS volta com `requiresAction` e o `clientSecret`; recusa = `CardRefusedError`) e `forgetSavedCard` (detach)
  - Tipos de pagamento por `allowed_payment_method_types` (lista explícita; nunca `payment_method_types`) e versão da API fixada em `STRIPE_API_VERSION` (`2026-11-18.endive`; `apiVersion` na configuração troca)
- **Entradas:** `src/index.ts`
- **Precisa de:** chave secreta da conta recebedora e segredo do endpoint do webhook (uma instância por conta); no navegador, Stripe.js com a chave pública.
- **Compatibilidade:** Bun/Node; sem o SDK oficial (`fetch` injetável).
- **Usado por:** `reservada` (previsto)

### @adatechnology/hotmart-payment-provider
- **Versão:** `0.1.3` · `packages/backend/hotmart-payment-provider`
- **Para quê:** Plugin Hotmart: webhook 2.0.0 (hottok) normalizado e links de checkout.
- **O que você ganha:**
  - `createHotmartPaymentProvider`, `readHotmartOfferCode`
- **Entradas:** `src/index.ts`
- **Precisa de:** Hottok e URLs de checkout.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** Sem README.

### @adatechnology/marketplace-contracts
- **Versão:** `0.1.0` · `packages/backend/marketplace-contracts`
- **Para quê:** Camada comum dos marketplaces de delivery (iFood, 99Food, Open Delivery): pedido, eventos, negociações, financeiro e avaliações.
- **O que você ganha:**
  - Porta `MarketplaceProvider`; mapeamento do status do PDV para a ação da plataforma (`actionForStatus`, `actionsToSend`)
  - Helpers HTTP: `TokenCache`, `withRetry`, `parseJsonKeepingBigInts`
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma (sem I/O).
- **Compatibilidade:** Isomórfico.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/ifood-marketplace-provider
- **Versão:** `0.1.0` · `packages/backend/ifood-marketplace-provider`
- **Para quê:** Conector da Merchant API do iFood.
- **O que você ganha:**
  - Polling de eventos com acknowledgment, detalhe do pedido, ações, cancelamento, negociações, financeiro v3, avaliações v2, webhook HMAC
- **Entradas:** `IfoodMarketplaceProvider` em `src/index.ts`
- **Precisa de:** Credenciais do iFood.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/food99-marketplace-provider
- **Versão:** `0.1.0` · `packages/backend/food99-marketplace-provider`
- **Para quê:** Conector da 99Food no protocolo próprio.
- **O que você ganha:**
  - Webhook assinado, token por loja, ações, cancelamento, reembolso e financeiro
- **Entradas:** `Food99MarketplaceProvider` em `src/index.ts`
- **Precisa de:** Credenciais da 99Food.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/opendelivery-marketplace-provider
- **Versão:** `0.1.0` · `packages/backend/opendelivery-marketplace-provider`
- **Para quê:** Conector do padrão Open Delivery (Abrasel), serve a qualquer plataforma do padrão.
- **O que você ganha:**
  - OAuth, polling, ações, cancelamento e webhook HMAC
- **Entradas:** `OpenDeliveryMarketplaceProvider` em `src/index.ts`
- **Precisa de:** URL e credenciais da plataforma.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/expense-contracts
- **Versão:** `0.1.0` · `packages/backend/expense-contracts`
- **Para quê:** Regras puras de contas a pagar: vencimento, recorrência, parcelas, reajuste, previsão, lembretes e o fluxo de conversa para lançar conta.
- **O que você ganha:**
  - Dinheiro como texto de duas casas, contas em `bigint`, datas civis
  - `conversation`: máquina de estados para lançar conta por WhatsApp ou chat
  - `whatsappInput`: interpreta "R$ 1.500,50", "amanhã", "paguei 150"
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma (sem I/O).
- **Compatibilidade:** Isomórfico.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/expense-module
- **Versão:** `0.1.3` (a próxima publicação sai `0.2.0`, migration `0001` aditiva) · `packages/backend/expense-module` · subpaths: `./schema`, `./http/fetch`, `./openapi`
- **Para quê:** Contas a pagar com banco: categorias, contas fixas e variáveis, vencimentos gerados, baixa, histórico de valor e resumo.
- **O que você ganha:**
  - `createExpenseModule`: categorias, contas, vencimentos, pagar e reabrir, resumo do período
  - Rotas por `createExpenseRoutes` e OpenAPI
  - 0.2: `installments: [{ dueDate, amount }]` na conta variável (boleto 30/60/90; soma = total, um vencimento por parcela com `installmentNumber`)
  - 0.2: `sourceRef` único por empresa (ex.: `purchase-receipt:<id>`): lançar de novo devolve a existente, também em paralelo; `findExpenseBySourceRef`
  - 0.2: `hooks.onOccurrenceSettled` / `onOccurrenceReopened` (com a conta e o vencimento; erro vai para `onHookError` e não desfaz a baixa) — é como Compras sabe que a nota foi paga
- **Entradas:** `createExpenseModule` em `src/ExpenseModule.ts`; `runExpenseMigrations`; `./schema`, `./http/fetch`, `./openapi`
- **Precisa de:** PostgreSQL (Drizzle). Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <1` (não aceita 1.x); schema `expense`; migrations com journal.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/expense-mcp
- **Versão:** `0.1.0` · `packages/mcp/expense-mcp`
- **Para quê:** Servidor MCP de contas a pagar: o Claude consulta e lança contas pela API do produto.
- **O que você ganha:**
  - Ferramentas de consulta e lançamento, como `list_expense_categories` (lista completa no README)
- **Entradas:** Binário do pacote, registrado com `claude mcp add`
- **Precisa de:** API que exponha as rotas do `expense-module`; o MCP nunca fala com o banco.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/stock-mcp
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/mcp/stock-mcp`
- **Para quê:** Servidor MCP de estoque: o Claude consulta e registra pela API do produto (nunca pelo banco).
- **O que você ganha:**
  - Leitura: `list_stock_levels`, `list_expiring_batches`, `get_losses_report`, `list_suppliers`, `list_last_purchase_prices`
  - Escrita (fora do `STOCK_MCP_READ_ONLY`): `record_stock_loss`, `write_off_expired_batches`
  - Insumo por nome, quantidade em pt-BR, dias civis no `STOCK_TIME_ZONE`; token fixo ou OAuth renovado
- **Entradas:** Binário do pacote, registrado com `claude mcp add`
- **Precisa de:** API que exponha as rotas do `stock-module` 0.2+.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum ainda.

### @adatechnology/fiscal-provider-mcp
- **Versão:** `0.1.0` · `packages/mcp/fiscal-provider-mcp`
- **Para quê:** Servidor MCP **offline e sem segredo** sobre o `fiscal-provider`: nenhuma ferramenta recebe certificado ou senha, nenhuma chama a rede do governo.
- **O que você ganha:**
  - `nfse_nacional_preview_dps` (Id de 45 caracteres, XML, versão do leiaute, avisos), `nfse_nacional_explain_error`, `nfse_nacional_checklist`, `validate_tax_id`, `nfse_nacional_describe_flow`
  - Códigos `E****` rotulados pela fonte: `medido` (E1235, E0322, E0316, reproduzidos na produção restrita) ou `terceiros` (não oficial); a prévia aceita `layoutVersion` e mostra o 1.02 de homologação; a prévia e o checklist recusam/listam o grupo IBS/CBS sem `indFinal`, `cIndOp`, CST ou `cClassTrib` (sem padrão desde o `fiscal-provider` 0.11)
- **Entradas:** Binário do pacote, registrado com `claude mcp add`
- **Precisa de:** nada além do pacote; `NFSE_NACIONAL_DEFAULT_ENVIRONMENT` opcional (`homologacao` padrão).
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum ainda.

### @adatechnology/fiscal-provider
- **Versão:** `0.10.0` (IBS/CBS sem padrão e carimbo CANCELADA no DANFSe saem na `0.11` pelo changeset) · `packages/backend/fiscal-provider`
- **Para quê:** Emissão de documentos fiscais brasileiros direto na SEFAZ ou prefeitura, sem intermediário.
- **O que você ganha:**
  - NFC-e (65), NF-e (55), NFS-e (ABRASF), CT-e (57) e SAT; o `index` traz também tipos de MDF-e
  - **NFS-e Nacional** (`model: 'nfse-nacional'`, `NfseNacionalProvider`): emite, cancela e **consulta** direto na API Sefin Nacional (gov.br/nfse), sem intermediário nem banco/fila do app. `consult({ config, chaveAcesso })` devolve `authorized`/`cancelled` (cancelada vence autorizada, pelo evento 101101) com número, instante e valor lidos do XML, ou `not_found`/`invalid_key`/`malformed`/`error`. `deriveNfseNacionalDpsNumber(semente)` gera o `nDPS` estável por tentativa e `isAmbiguousNfseNacionalFailure(resultado)` separa recusa de falha em que a nota pode ter nascido (5xx, duplicidade). Quem usa só faz a cola com banco e certificado. DPS v1.02 em `homologacao` (padrão desde a 0.10: a produção restrita recusa 1.00/1.01 com `E1235`; com IBS/CBS o NBS é obrigatório e o SDK recusa antes, como a Sefin faz com `E0322`; **desde a 0.11 o grupo IBS/CBS não tem padrão**: com a reforma ligada `ibscbs.indicadorFinal`, `indicadorOperacao` (cIndOp), `cst` e `classificacaoTributaria` (cClassTrib) são obrigatórios, conferidos no formato e recusados antes de enviar com `FISCAL_VALIDATION_ERROR` e `field: 'ibscbs.<campo>'`; `ibscbs: false` omite o grupo), `layoutVersion` (`'1.00' | '1.01' | '1.02'`) força a versão e `resolveNfseNacionalLayout(config)` a mostra; chave de acesso de 50 posições `[0-9A-Z]` (a Sefin devolve letras) em `consult`, `cancel` e DANFSe; `isAmbiguousNfseNacionalFailure` reconhece `E0014` pelo código; o transporte padrão valida o certificado do servidor (cadeia pública da Sefin). Assinatura RSA-SHA256 com o A1, mTLS, `homologacao` = produção restrita. Guia: `docs/nfse-nacional.md` (vai no pacote npm). Tudo entra por parâmetro (`NfseNacionalConfig`, `nfseNacionalData`); numeração da DPS é de quem chama Em `producao` o DPS sai no esquema `DPS_v1.00` (`versao="1.00"`, **sem** `finNFSe`, `indDest`, `IBSCBS` nem `cNBS`; segundo o SDK a produção real recusa o 1.01 com `E1235`, e o DPS gerado valida limpo no XSD 1.00); `camposReformaTributaria` força o contrário (1.01, como antes). **PDF (DANFSe)**: `renderNfseNacionalDanfse({ xml, logo?, notice?, accentColor?, consultaUrlPrefix?, cancelled? })` devolve `{ bytes, pageCount }` a partir do XML autorizado (logo da empresa como `Buffer` por parâmetro, QR de consulta pública, seções em caixas; IBS/CBS só se o XML trouxer, com a descrição da tabela só para código conhecido e `Cód. N` para o resto; faixa de produção restrita só com `tpAmb` 2; `cancelled: true` carimba `CANCELADA` sem tocar no XML); `parseNfseNacionalXmlForDanfse` lê o XML sem desenhar.
  - Assinatura A1, IBS/CBS (NT 2025.002), QR Code, DANFE e DANFCE em PDF, cancelamento
  - **DACCE e carta de correção**: `buildDaccePdf({ xml })` devolve o PDF (A4, com código de barras da chave) do evento CC-e (`procEventoNFe` ou `evento` avulso); `parseCorrectionLetterXml(xml)` lê ambiente (`homologation`/`production`/`unknown`), protocolo, sequência, texto, condições de uso, `cOrgao` e `cStat` e lança `CorrectionLetterXmlError`. `drawFiscalSheet` + tipos `FiscalSheet` são o desenhista genérico de folha fiscal (seções e grade de 12 colunas) que o DACCE usa e que serve a outros documentos auxiliares. Qual carta vale (maior sequência, cStat 135/136) é regra do produto, não do pacote
- **Entradas:** `createFiscalProvider` em `src/FiscalProviderFactory.ts`
- **Precisa de:** Certificado A1 do contribuinte (guardar cifrado, ver `secret-envelope`).
- **Compatibilidade:** Node e Bun.
- **Usado por:** `comandada`, `quickcart`, `transportada`, `supermercado-noemia`

## Infraestrutura, dados e observabilidade

### Cupons e promoções

### @adatechnology/coupon-contracts
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0` pelo changeset) · `packages/backend/coupon-contracts`
- **Para quê:** Contratos do trio de cupons: campanha, código, lead, resgate, schemas, erros, portas e o avaliador puro do desconto.
- **O que você ganha:**
  - `evaluateCampaign` puro: período (início inclusivo, fim exclusivo), limites total/por código/por cliente, escopo (tudo, produtos, categorias, etiquetas), compra mínima, teto, percentual ou fixo; devolve todos os motivos de recusa de uma vez
  - Schemas zod compartilhados com o formulário (`createCampaignSchema`, `redeemCouponSchema`, `captureLeadSchema`…) e `checkCampaignRules`
  - Erros `CouponError` com `publicDetails` (campos e motivos) que chegam ao cliente em `error.details`
  - `canonicalPhone`/`canonicalEmail` (dedupe), `generateCouponCode` sem caracteres ambíguos, `campaignState`
  - `buildCsv` (neutraliza fórmula) e `buildXlsx` sem dependência — servem a qualquer exportação de planilha
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico (Bun, Node, navegador).
- **Usado por:** nenhum ainda.

### @adatechnology/coupon-module
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/backend/coupon-module` · subpaths: `./http/fetch`, `./http/uws`, `./openapi`
- **Para quê:** Cupons e promoções com banco, para qualquer produto (reserva, pedido, assinatura): o pedido é uma referência opaca do host.
- **O que você ganha:**
  - CRUD de campanhas; código fixo (gerado se vazio), por lead (único por pessoa) ou lote com prefixo (até 10.000 por chamada); campanha automática e `findAutomatic` (maior desconto do carrinho)
  - `validateCoupon` (prévia), `redeemCoupon`/`releaseRedemption` idempotentes por `orderRef` com a campanha travada (limites não estouram em concorrência), código desativável
  - `captureLead`: campos e aceite (LGPD) por campanha, dedupe por telefone e e-mail canônicos (índice único), lote com `FOR UPDATE SKIP LOCKED`; portas `leadNotifier` (envio pelo `notification-module`) e `customerIdentity` (cliente do `customer-module`) depois do commit
  - Relatório (usos, liberações, desconto total, vendido, leads, códigos), listas paginadas de contatos, usos e códigos, exportação CSV/XLSX de todos os resultados do filtro com gancho de auditoria `onExported`
  - Rotas por `createCouponRoutes`: painel (`coupons:admin`), serviço para o backend do host (`coupons:service`) e públicas (banner, prévia, captação) que só sobem com `companyResolver` **e** `rateLimiter`; sem IP recusam; prévia pública responde recusa genérica; banner com `Vary: Host`
  - LGPD: `anonymiseLead` e `DELETE /campaigns/:id/leads/:leadId`; teto diário de contatos por campanha
  - `quoteCoupon` (`POST /coupons/quote`): desconto e total sem resgatar, por itens ou só subtotal — reserva como pedido (resgata na criação, libera ao recusar)
  - Contatos por período (`from`/`to`), `leadTag` da campanha no `onLeadCaptured`, automática que também capta, `outcome`/`codeResent` explícitos na captação, `leadReadScopes` só de leitura
  - Bun SQL e postgres.js (integração nos dois)
  - Nenhum dado pessoal nem código em log; `createInMemoryCouponPersistence` para teste do host
- **Entradas:** `createCouponModule` em `src/CouponModule.ts`; `createCouponRoutes`; `runCouponMigrations`; `couponOpenApiPaths` em `./openapi`
- **Precisa de:** PostgreSQL (Drizzle). Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <1`; schema `coupons`; journal `coupon_migrations` no formato clássico (`meta/_journal.json`).
- **Usado por:** nenhum ainda (Reservada tem a versão à mão a migrar).

### @adatechnology/coupons-ui
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/frontend/coupons-ui` · subpath: `./styles.css`
- **Para quê:** Telas de cupons com API injetada: painel e site.
- **O que você ganha:**
  - `CampaignsWorkspace` (tela composta): lista com busca (debounce, servidor), filtro de situação múltiplo, colunas ordenáveis, lote ativar/desativar, total, paginação, estado na URL e exportação da página ou de todos os resultados (CSV/XLSX); campanha com abas Configuração, Códigos, Contatos, Usos e Relatório (cada aba some sem o método da API)
  - Editor validado com os schemas do servidor; aviso "Confira: …" com atalho para cada campo; máscara de moeda e inteiros
  - Site: `CouponField` (desconto e todos os motivos), `LeadCaptureDialog` (só os campos pedidos, aceite, código com copiar), `CampaignBanner`
  - Headless: `useCampaignList`, `useCampaignEditor`, `useRecordList`, `useCouponPreview`, `useLeadCapture`
  - `CampaignsWorkspace readOnly` (recepção), filtro de período nos contatos com slot `renderDateRangeInput`, campo de etiqueta do cliente
  - Controles próprios sem nativo (grupo de botões, `listbox`, data/hora com máscara e fuso da empresa em `timeZone`, diálogo de confirmação)
  - Rótulos por `messages` (pt-BR padrão, `en`), slots opcionais `renderSelect`/`renderDateTimeInput` para os componentes do design system do host, tema por variáveis `--acp-*`
- **Entradas:** `src/index.ts`
- **Precisa de:** API compatível com `coupon-module` (interfaces `CouponsAdminApi`, `CouponsPublicApi`). Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** nenhum ainda.

### Fichas técnicas

### @adatechnology/recipe-contracts
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0` pelo changeset) · `packages/backend/recipe-contracts`
- **Para quê:** Contratos do trio de fichas técnicas: insumo, ficha, custo, lista de compras, schemas, erros, portas e o cálculo puro.
- **O que você ganha:**
  - Decimal exato sobre fração de `bigint` (`parseDecimal`, `multiply`, `divide`, `formatDecimal`, `toCents`) — nada de ponto flutuante em custo
  - Unidades `mg g kg ml l un dz` e `convertQuantity` exata entre as compatíveis
  - `calculateRecipeCost` (receita, porção, margem em centavos e pontos-base), `calculateIngredientNeedsExact` (consumo por produto, base da baixa de estoque), `buildShoppingList`/`shoppingListTable`
  - Schemas zod compartilhados com o formulário; decimal aceita vírgula
  - Portas `StockLevelPort` e `ProductReferencePort`; `buildCsv`/`buildXlsx` sem dependência
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico (Bun, Node, navegador).
- **Usado por:** nenhum ainda.

### @adatechnology/recipe-module
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/backend/recipe-module` · subpaths: `./http/fetch`, `./http/uws`, `./openapi`
- **Para quê:** Ficha técnica com banco para qualquer produto que vende algo produzido (restaurante, confeitaria, cozinha de pousada): o produto e o preço são do host.
- **O que você ganha:**
  - Insumos por empresa com custo `numeric(14,4)`, fornecedor e observações; lista paginada com busca, filtro de unidade e ordenação; exportação CSV/XLSX com gancho de auditoria
  - Ficha por `productId` opaco: linhas com conversão de unidade (200 g de um insumo em kg), rendimento, tempo e modo de preparo; gravação inteira numa transação, ids de linha preservados
  - Custo por receita e por porção e margem sobre `salePriceCents` do host; lote de até 500 produtos (`POST /recipe-costs`)
  - Lista de compras a partir de quantidades previstas; desconta estoque se o host ligar `StockLevelPort` (sem ela, necessidade bruta)
  - Integridade no banco: FK composta (linha só aponta para insumo da mesma empresa), `RESTRICT` ao apagar insumo em uso, troca de unidade que quebraria linhas recusada
  - Rotas por `createRecipeRoutes`: leitura, escrita e serviço com escopos configuráveis (`recipes:read/write/service`); empresa do token; id inválido = 404
  - `lookupRecipes` (rota de serviço) para o futuro `stock-module` e para o backend do host; `createInMemoryRecipePersistence` para teste do host
- **Entradas:** `createRecipeModule` em `src/RecipeModule.ts`; `createRecipeRoutes`; `runRecipeMigrations`; `recipeOpenApiPaths` em `./openapi`
- **Precisa de:** PostgreSQL (Drizzle). Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <1`; schema `recipes`; journal `recipe_migrations` no formato clássico (`meta/_journal.json`).
- **Usado por:** nenhum ainda (Comandada tem a versão à mão a migrar: `docs/adoption/comandada-recipe-stock-coupons.md`).

### @adatechnology/recipes-ui
- **Versão:** `0.2.0` (a próxima publicação sai `0.3.0`) · `packages/frontend/recipes-ui` · subpath: `./styles.css`
- **Para quê:** Telas de ficha técnica com API injetada.
- **O que você ganha:**
  - `IngredientsWorkspace`: busca com rótulo, filtro de unidade múltiplo, ordenação, zebra (cartões no celular), paginação no servidor, total, exportar página ou todos (CSV/Excel), criar/editar/excluir com confirmação; slot `renderRowActions`
  - `RecipeEditor` dentro do produto do host: busca de insumo enquanto digita, unidade só entre as compatíveis, custo por linha e resumo ao vivo com o mesmo cálculo do servidor
  - `RecipeCostSummary` e `ShoppingListWorkspace` (origens de quantidade do host, estoque quando ligado, exportação)
  - Headless: `useIngredientList`, `useRecipeEditor`, `useShoppingList`; sem controle nativo; `renderSelect` do host; rótulos por `messages` (pt-BR, `en`); tema `--arc-*`
  - Peças base para telas irmãs (`stock-ui`): `Field`, `SelectField`, `Pagination`, `SortHeader`, `ConfirmDialog`, `Feedback` e, desde a 0.2, `ListToolbar`, `ExportMenu`, `buildSpreadsheetBlob`, `downloadBlob`
  - Desde a 0.3, `Pagination` recebe `total`: a contagem de resultados fica junto da paginação (não na barra de busca) e a barra some quando a lista está vazia. `ListToolbar.total` ficou opcional (legado)
- **Entradas:** `src/index.ts`
- **Precisa de:** API compatível com `recipe-module` (interface `RecipesApi`). Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** nenhum ainda.

### Estoque

### @adatechnology/stock-contracts
- **Versão:** `0.2.0` (a próxima publicação sai `0.3.0`) · `packages/backend/stock-contracts`
- **Para quê:** Contratos do trio de estoque: saldo, lote, movimento, inventário, baixa por pedido, perdas, fornecedores.
- **O que você ganha:** schemas zod de entrada, ajuste, perda, baixa e inventário; erros `StockError`; portas `IngredientCatalogPort` e `RecipeSourcePort` no formato do `recipe-module`; `planFefoConsumption` puro. Na 0.2: `LOSS_CATEGORY` (perda com categoria, `count_difference` no inventário), `lossReportQuerySchema` e `LossReport` em centavos, períodos puros (`localDateIn`, `bucketOfLocalDate`, `listBuckets`), `writeOffExpiredSchema` e `onBatchesWrittenOff`, `autoWriteOffExpired`, schemas e tipos de fornecedor, preferido por insumo e último preço, `StockIngredient.costPerUnit` opcional.
- **Entradas:** `src/index.ts`
- **Precisa de:** `@adatechnology/recipe-contracts` (unidades e decimal exato).
- **Compatibilidade:** Isomórfico. 0.2 só acrescenta (campos novos de resposta opcionais no tipo). 0.3 (Compras): `receiveBatchSchema.sourceKey`, `IncomingSupplyPort`, `SupplierDirectoryPort`, `StockSuppliersManagedExternallyError`, `StockLevelView.incomingQuantity/projectedQuantity/nextExpectedAt` e `BelowMinimumEvent.incomingQuantity` opcionais.
- **Usado por:** nenhum ainda.

### @adatechnology/stock-module
- **Versão:** `0.2.0` (a próxima publicação sai `0.3.0`, sem migration nova) · `packages/backend/stock-module` · subpaths: `./http/fetch`, `./http/uws`, `./openapi`
- **Para quê:** Estoque opcional sobre os insumos e fichas do `recipe-module`, ligado só para as empresas que usam.
- **O que você ganha:**
  - Saldo por insumo (`numeric(14,4)`, pode ficar negativo e aparece), mínimo com gancho `onBelowMinimum` uma vez por cruzamento
  - Lotes com validade e custo; varredura `scanExpiringBatches` para o job diário do host (`onBatchesExpiring` por empresa)
  - Movimentos `in`/`out`/`adjust`/`loss` com motivo e autor; perda de lote certo ou FEFO
  - `deductOrder`: baixa pela ficha, idempotente por linha do pedido (PK em `stock.deductions`), FEFO, níveis travados em ordem (sem deadlock)
  - Inventário com contagem parcial, um aberto por empresa (índice parcial), aplicado contra o saldo do momento
  - `useCases.getLevels` implementa o `StockLevelPort` do `recipe-module` (lista de compras desconta o saldo)
  - `isEnabledForCompany`: desligado = rotas 404, baixa `disabled`, `getLevels` vazio
  - 0.2: perda com categoria e inventário com `count_difference`; `getLossReport` (`GET /reports/losses`) por período, categoria e insumo, série por dia/semana/mês no fuso, valor pelo custo do lote, senão pelo `costPerUnit` do insumo, senão "sem custo"
  - 0.2: `writeOffExpiredBatches` (`POST /batches/expired/write-offs`), um lote ou todos, idempotente (chave em `stock.deductions`); `autoWriteOffExpired` no `scanExpiringBatches`; gancho `onBatchesWrittenOff`
  - 0.2: fornecedores (`/suppliers`), fornecedor na entrada de lote, preferidos por insumo (`/ingredients/:id/suppliers`), último custo pago por insumo e fornecedor (`/purchases/last-prices`)
  - 0.3: entrada idempotente por `sourceKey` (a chegada de Compras reenviada não duplica); `providers.incoming` põe "a caminho" e "previsto" no saldo e no aviso de mínimo; `providers.supplierDirectory` faz de Compras a fonte dos fornecedores (cadastro local só leitura, 409; espelho com o mesmo id)
- **Entradas:** `createStockModule`, `createStockRoutes`, `runStockMigrations`, `stockOpenApiPaths`
- **Precisa de:** PostgreSQL (Drizzle); portas de catálogo e de fichas (ex.: `recipe-module`).
- **Compatibilidade:** Drizzle peer `>=0.36.0 <1`; schema `stock`; journal `stock_migrations`.
- **Usado por:** nenhum ainda (roteiro de adoção: `docs/adoption/comandada-recipe-stock-coupons.md`).

### @adatechnology/stock-ui
- **Versão:** `0.2.0` (a próxima publicação sai `0.3.0`) · `packages/frontend/stock-ui` · subpath: `./styles.css`
- **Para quê:** Telas de estoque sobre as peças e tokens do `recipes-ui` (vão dentro do `RecipesProvider`).
- **O que você ganha:** `IngredientStockButton` para o slot da lista de insumos, `IngredientStockPanel` (saldo, mínimo, entrada com validade digitada, ajuste, perda, lotes, movimentos), `StockLevelsWorkspace`, `InventoryWorkspace`; sem controle nativo. Na 0.2: `LossReportWorkspace` (filtros, totais, tendência SVG, tabela ordenável, exportação), `ExpiredWriteOffAction`, `SuppliersWorkspace` + `SupplierDialog`, fornecedor na entrada e categoria na perda, `IngredientSuppliersSection` no painel; cada ação aparece só se o `StockApi` tiver o método. Na 0.3: coluna "A caminho" (com a data prevista) no `StockLevelsWorkspace` quando o saldo traz `incomingQuantity`; com Compras como fonte dos fornecedores, o host não passa `createSupplier`/`updateSupplier`/`deleteSupplier` e a tela fica só leitura.
- **Entradas:** `src/index.ts`
- **Precisa de:** `recipes-ui`; API compatível com `stock-module` (`StockApi`). Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** nenhum ainda.

### Compras

### @adatechnology/purchase-contracts
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/backend/purchase-contracts`
- **Para quê:** Contratos do trio de Compras: fornecedor, item do fornecedor, pedido, chegada, sugestão, prévia da NF-e, relatórios.
- **O que você ganha:** schemas zod das rotas; erros `PURCHASE_*`; portas opcionais `ItemCatalogPort`, `StockReceiptPort`, `PayablesPort`, `DemandSourcePort`, `OrderDispatchPort` e `PurchaseHooks`; regras puras `allowedActions`/`requiresApproval`/`isOrderLate`, `computeTotals`/`allocateExtras`/`landedUnitCost`/`weightedAverageCost`/`divergenceOf`, `buildSuggestion`, `buildInstallments`/`parsePaymentTerms`, `buildOrderMessage`; `parseNfeXml` (NF-e 4.00 com rastro de lote, totais e duplicatas; recusa DTD).
- **Entradas:** `src/index.ts`
- **Precisa de:** `@adatechnology/recipe-contracts` (unidades e decimal exato), `zod`.
- **Compatibilidade:** Isomórfico.
- **Usado por:** nenhum ainda.

### @adatechnology/purchase-module
- **Versão:** `0.0.0` (primeira publicação sai `0.1.0`) · `packages/backend/purchase-module` · subpaths: `./http/fetch`, `./http/uws`, `./openapi`
- **Para quê:** Compras com banco, opcional por empresa e independente: funciona sozinho; estoque, contas a pagar, ficha técnica e envio entram por portas.
- **O que você ganha:**
  - Fornecedores com condição de pagamento, prazo de entrega, pedido mínimo, dias de entrega, WhatsApp; documento único por empresa
  - Item do fornecedor com unidade de compra → unidade de estoque (saco 25 kg → kg), prioridade e último preço; histórico de preço (`/prices/history`)
  - Pedido com número sequencial por empresa (seguro sob concorrência), previsão, frete/desconto, condição; `submit` → aprovação acima de `approvalThresholdFor` (escopo `approve`, quem submeteu não aprova) → `send` por canal (`OrderDispatchPort`) ou copiar o texto → `receive` quantas vezes precisar → `close`/`cancel` com motivo; `duplicate`
  - Chegada parcial com lote, validade, rateio de frete e desconto centavo a centavo, custo de chegada na unidade de estoque, divergência de quantidade/preço com motivo, parcelas; `idempotencyKey` e chave da NF-e únicas; porta de estoque/contas fora do ar = `failed` e `retry` com as mesmas chaves
  - `nfe.preview`: lê o XML, casa com o fornecedor (CNPJ), o catálogo dele e as linhas pendentes do pedido
  - Leituras para os outros módulos: `insights.incoming` (a caminho), `insights.itemCosts` (último e médio na janela), `suppliers.findMany` (diretório do estoque); rotas `/service/*`
  - `suggestion` (falta − a caminho, arredondada para a embalagem, por fornecedor preferido) e `suggestion/orders` (um rascunho por fornecedor)
  - `jobs.scanLateOrders` (uma vez por dia por pedido, `onOrdersLate`); relatórios de gasto (fornecedor/item/mês, CSV/XLSX) e de entrega dos fornecedores
  - `recordPayment` (por parcela): a nota fica `open`/`partial`/`paid` conforme a baixa no contas a pagar
- **Entradas:** `createPurchaseModule`, `createPurchaseRoutes`, `runPurchaseMigrations`, `purchaseOpenApiPaths`
- **Precisa de:** PostgreSQL (Drizzle). Portas opcionais: `catalog` (ex.: `recipe-module`), `stock` (`stock-module` 0.3), `payables` (`expense-module` 0.2), `demand`, `dispatch` (`meta-whatsapp-module`, `email-provider`).
- **Compatibilidade:** Drizzle peer `>=0.36.0 <1`; schema `purchase`; journal `purchase_migrations`.
- **Usado por:** nenhum ainda (roteiro de adoção: `docs/adoption/comandada-purchases.md`).

### @adatechnology/purchase-ui
- **Versão:** `0.1.0` · `packages/frontend/purchase-ui` · subpath: `./styles.css`
- **Para quê:** Telas de Compras sobre as peças e tokens do `recipes-ui` (vão dentro do `RecipesProvider`).
- **O que você ganha:** `PurchaseOrdersWorkspace` (busca, situação, só atrasados), `PurchaseOrderPanel` (ações só da situação e do que o host ligou, chegadas com "tentar de novo"), `NewOrderDialog`, `SendOrderDialog` (texto pronto, canais ligados, copiar e marcar como enviado), `ReceiveOrderForm` (conferência parcial com lote, validade, motivo da diferença, frete e importação do XML da NF-e), `PurchaseSuggestionWorkspace`, `PurchaseSuppliersWorkspace` + `PurchaseSupplierDialog`, `PurchaseReportsWorkspace`; funções puras do rascunho da chegada (`buildReceiveRows`, `applyNfePreview`, `toReceiveInput`); pt-BR e en.
- **Entradas:** `src/index.ts`
- **Precisa de:** `recipes-ui`; API compatível com `purchase-module` (`PurchaseApi`). Peers: `react`, `react-dom`.
- **Compatibilidade:** React 18+.
- **Usado por:** nenhum ainda.

### @adatechnology/module-http
- **Versão:** `0.2.0` · `packages/backend/module-http` · subpaths: `./fetch`, `./uws`, `./openapi`, `./testing`
- **Para quê:** Camada HTTP compartilhada dos módulos: a rota é dado, e dela saem o adaptador `fetch`, o adaptador uWebSockets e o OpenAPI.
- **O que você ganha:**
  - `compileRoutes`, `dispatchRoute`, `findRoute`
  - `resolveClientIp({ headers, socketAddress, trustedHeader })`: IP do cliente atrás de proxy, só confia no cabeçalho que a borda põe (`x-real-ip` ou último salto de `x-forwarded-for`), recusa texto que não é endereço e agrupa IPv6 por /64
  - `./fetch` (`createModuleFetchRouter`), `./uws`, `./openapi`, `./testing`
  - Escopo checado no despachante: `requiredScopes` (basta um, senão 403); rota `admin`/`service` sem declarar exige ao menos um escopo na identidade
  - Resultado `binary` (arquivo para baixar com `Content-Type` próprio, ex.: XLSX) nos dois adaptadores
  - `router.handle(request, { ip })` no adaptador fetch: o IP do cliente chega à rota em `context.ip` (chave de limitador)
  - Erro de domínio com `publicDetails` (campos recusados, motivos): vai para `error.details` na resposta; `details` continua só no log
- **Entradas:** `src/index.ts`
- **Precisa de:** uWebSockets.js é peer opcional (só `./uws`).
- **Compatibilidade:** Bun/Node.
- **Usado por:** `ada-technology`, `quickcart`, `transportada`, `supermercado-noemia`, `entrelacos`

### @adatechnology/drizzle-provider
- **Versão:** `0.1.1` · `packages/backend/drizzle-provider`
- **Para quê:** Provider Drizzle tipado para Bun SQL e PostgreSQL.
- **O que você ganha:**
  - `createDrizzleProvider`
- **Entradas:** `src/index.ts`
- **Precisa de:** PostgreSQL.
- **Compatibilidade:** Bun.
- **Usado por:** `transportada`
- **Atenção / não verificado:** Sem README.

### @adatechnology/object-storage-provider
- **Versão:** `0.3.1` · `packages/backend/object-storage-provider`
- **Para quê:** Storage S3-compatível imutável para Bun, com URLs assinadas.
- **O que você ganha:**
  - `createObjectStorageProvider`: `put`, `get`, `head`, `delete`, `createSignedDownload`, `createSignedUpload`, `health`
- **Entradas:** `src/index.ts`
- **Precisa de:** Bucket S3-compatível.
- **Compatibilidade:** Bun.
- **Usado por:** `ada-technology`, `comandada`, `quickcart`, `transportada`, `supermercado-noemia`
- **Atenção / não verificado:** Sem README.

### @adatechnology/rabbitmq-provider
- **Versão:** `0.1.1` · `packages/backend/rabbitmq-provider`
- **Para quê:** Provider RabbitMQ tipado para workers e APIs.
- **O que você ganha:**
  - `createRabbitMqProvider`
- **Entradas:** `src/index.ts`
- **Precisa de:** RabbitMQ.
- **Compatibilidade:** Bun.
- **Usado por:** `transportada`
- **Atenção / não verificado:** Sem README.

### @adatechnology/cache
- **Versão:** `0.0.1` · `packages/backend/cache`
- **Para quê:** Cache em memória com TTL e `maxSize`.
- **O que você ganha:**
  - `new Cache<T>({ ttlMs, maxSize })`
- **Entradas:** `Cache` em `src/index.ts`
- **Precisa de:** Nenhuma (memória do processo). Para Redis compartilhado, `nestjs-cache`.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/infra-contracts
- **Versão:** `0.5.0` · `packages/backend/infra-contracts`
- **Para quê:** Contratos do módulo de infraestrutura Railway: tipos, erros e portas.
- **O que você ganha:**
  - `INFRA_ERROR_CODES` e `INFRA_AUDIT_ACTION` estáveis; portas de auditoria, senha e repositórios
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Isomórfico.
- **Usado por:** `ada-technology`

### @adatechnology/infra-module
- **Versão:** `0.5.1` · `packages/backend/infra-module` · subpaths: `./testing`
- **Para quê:** Gestão de infraestrutura Railway: inventário, ligar e desligar ambiente (bancos primeiro), agenda, custos e token cifrado.
- **O que você ganha:**
  - `PowerOffEnvironmentUseCase`, `PowerOnEnvironmentUseCase`, `SaveEnvironmentScheduleUseCase`, `GetInfraCostsUseCase`, `RunInfraSchedulesUseCase`
  - Integração do token do workspace, guardado cifrado
  - Desligar pausa a agenda cron do serviço (troca por `INFRA_CRON_PAUSED_SCHEDULE`, 29/fev) e ligar devolve a original; sem isso o provedor segue criando deployments de um serviço desligado
- **Entradas:** `src/InfraModule.ts`; `createRailwayGateway`; `./testing`
- **Precisa de:** PostgreSQL (Drizzle); portas de cache com compare-and-set, auditoria e verificação de senha; token Railway. Peers: `drizzle-orm`.
- **Compatibilidade:** Drizzle peer `>=0.36.0 <1` (não aceita 1.x); schema `infra`.
- **Usado por:** `ada-technology`

### @adatechnology/infra-ui
- **Versão:** `0.3.3` · `packages/frontend/infra-ui`
- **Para quê:** Tela de ambientes (ligar, desligar, agenda), custos e integração do token do provedor.
- **O que você ganha:**
  - `InfraWorkspace` (abas Ambientes, Custos e Integração) e hooks headless
- **Entradas:** `src/index.ts`
- **Precisa de:** API `InfraApi` implementada pelo host. Peers: `@tanstack/react-query`, `react`, `react-dom`.
- **Compatibilidade:** React 18+, peer `@tanstack/react-query`.
- **Usado por:** `ada-technology`

### @adatechnology/logger
- **Versão:** `0.1.0` · `packages/backend/logger`
- **Para quê:** Logger JSON estruturado com contexto por `AsyncLocalStorage`, `TraceStack`, middleware Bun/uWebSockets e redação de campos.
- **O que você ganha:**
  - `createLogger`, `runWithContext`, `createContext`, `traceMethod`
  - `redact` e `DEFAULT_REDACTED_KEYS`: redação central de campos sensíveis
  - `createUwsMiddleware`, `createHttpHandler`
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma.
- **Compatibilidade:** Bun/Node.
- **Usado por:** `transportada`

### @adatechnology/http-client
- **Versão:** `1.0.0` · `packages/backend/http-client`
- **Para quê:** Cliente HTTP (fetch) com retry, timeout e cabeçalhos de rastreio do `logger`.
- **O que você ganha:**
  - `HttpClient`, `createHttpClient`, `HttpError`
- **Entradas:** `src/index.ts`
- **Precisa de:** Peer `@adatechnology/logger`. Peers: `@adatechnology/logger`.
- **Compatibilidade:** Bun/Node.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/logger-client
- **Versão:** `0.0.3` · `packages/frontend/logger-client`
- **Para quê:** Logger isomórfico de cliente (mobile, web, desktop) com rastreio de requisição.
- **O que você ganha:**
  - `initTraceContext`, `getGlobalTraceContext`, `TraceContext`
- **Entradas:** `src/index.ts`
- **Precisa de:** Backend que devolva `x-trace-id`.
- **Compatibilidade:** React Native, web, Node e Electron.
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** Sem README no pacote; o README da raiz o descreve.

### @adatechnology/nestjs-logger
- **Versão:** `0.2.5` · `packages/backend/nestjs-logger`
- **Para quê:** Logger NestJS (Winston e OpenTelemetry) com contexto por requisição.
- **O que você ganha:**
  - `LoggerModule.forRoot`, `LOGGER_PROVIDER`, `HttpLoggingInterceptor`, `RequestContextMiddleware`, `runWithContext`
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma. Peers: `@nestjs/common`, `@nestjs/core`.
- **Compatibilidade:** NestJS.
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** O README cita outro nome no import: use o nome do `package.json`.

### @adatechnology/nestjs-cache
- **Versão:** `0.0.26` · `packages/backend/nestjs-cache`
- **Para quê:** Cache NestJS com implementação em memória e Redis.
- **O que você ganha:**
  - `CacheModule` com providers `in-memory` e `redis`
- **Entradas:** `src/index.ts`
- **Precisa de:** Redis opcional (`ioredis`). Peers: `@nestjs/common`, `@nestjs/core`.
- **Compatibilidade:** NestJS.
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** Sem README.

### @adatechnology/nestjs-http-client
- **Versão:** `0.0.32` · `packages/backend/nestjs-http-client`
- **Para quê:** Módulo HTTP NestJS (axios) com Promise e Observable, ids de requisição e cache.
- **O que você ganha:**
  - `HttpModule.forRoot` e `forRootAsync`, `UseHttpRequestId`
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma. Peers: `@nestjs/common`, `@nestjs/core`.
- **Compatibilidade:** NestJS, axios, rxjs.
- **Usado por:** nenhum app do workspace declara a dependência
- **Atenção / não verificado:** O README cita outro nome no import: use o nome do `package.json`.

### @adatechnology/media-processor
- **Versão:** `0.0.2` · `packages/backend/media-processor` · subpaths: `./types`, `./services`
- **Para quê:** Serviço de dublagem e legendas de vídeo, com fila e progresso por WebSocket.
- **O que você ganha:**
  - Pipeline de extrair áudio, transcrever, traduzir, gerar, alinhar e remuxar; saída em dublagem ou SRT/VTT
  - `MediaJobService`, `SubtitleService`, `WebSocketService`
- **Entradas:** `src/index.ts`
- **Precisa de:** Redis (BullMQ), PostgreSQL e ffmpeg.
- **Compatibilidade:** Node.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/cargo-placement
- **Versão:** `0.1.0` · `packages/backend/cargo-placement` · subpaths: `./fixtures`
- **Para quê:** Empacotador de carga do baú (TransportAdA): posiciona caixas por parada numa grade de 5 cm.
- **O que você ganha:**
  - `resolveCargoLayout`, `resolveCargoPlacement`, `resolveCargoPlanLayers`; aritmética decimal em `bigint`; `deadline` opcional
- **Entradas:** `src/index.ts`; `./fixtures`
- **Precisa de:** Nenhuma (puro).
- **Compatibilidade:** Bun; pensado para worker thread.
- **Usado por:** `transportada`

## Internos e exemplos

### @adatechnology/shared
- **Versão:** `0.0.3` (privado, não publicado) · `packages/backend/shared`
- **Para quê:** Utilitários internos dos pacotes NestJS (tracing, erros, tipos). Privado, nunca publicado.
- **O que você ganha:**
  - Tracing OpenTelemetry, Datadog e CloudTrace
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma. Peers: `@opentelemetry/api`, `@nestjs/common`, `@nestjs/core`.
- **Compatibilidade:** NestJS.
- **Usado por:** nenhum app do workspace declara a dependência

### @adatechnology/nestjs-package
- **Versão:** `0.1.1` (privado, não publicado) · `packages/backend/nestjs-package`
- **Para quê:** Molde de pacote NestJS. Privado.
- **O que você ganha:**
  - Exemplo de módulo e service
- **Entradas:** `src/index.ts`
- **Precisa de:** Nenhuma. Peers: `@nestjs/common`, `@nestjs/core`.
- **Compatibilidade:** NestJS.
- **Usado por:** nenhum app do workspace declara a dependência

### frontend-example
- **Versão:** `0.0.0` (privado, não publicado) · `packages/frontend/example`
- **Para quê:** App Vite de exemplo (`packages/frontend/example`) que consome `conversations-ui` e `products-ui`. Privado.
- **O que você ganha:**
  - Referência de montagem das telas
- **Entradas:** `packages/frontend/example`
- **Precisa de:** Ver o exemplo.
- **Compatibilidade:** React, Vite.
- **Usado por:** nenhum app do workspace declara a dependência

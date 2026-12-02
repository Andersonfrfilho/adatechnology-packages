---
'@adatechnology/content-module': minor
---

Rotas da comunidade: `/community/*` (listar, criar, ler, editar, enviar e excluir o próprio post, foto) com a sessão resolvida por `CommunityAuthorPort` a cada requisição e `Cache-Control: no-store`; `POST /public/posts/:id/reports` (202); moderação da equipe (`approve`, `reject`, `unpublish-community`, `POST /posts/moderation`), `GET/PUT /settings`, `GET /reports` e `POST /reports/:id/resolve`; filtro `origin` em `GET /posts` e `GET /public/posts`. Todas só com `providers.communityAuthor` (tabela de rotas igual à de antes sem ela). Novo `CONTENT_RATE_LIMITED_OPERATIONS` para o app limitar a taxa. `posts.pending_revision` passa a ser gravado como objeto jsonb (antes o driver bun-sql gravava string JSON); a leitura aceita as duas formas.

---
'@adatechnology/content-module': minor
'@adatechnology/content-contracts': patch
---

Posts da comunidade, lado da equipe: aprovar, recusar (com nota), despublicar e arquivar, em lote com `Promise.allSettled` e resultado por id; aprovar uma revisão copia o texto novo para o post no ar e recusar deixa o antigo. Configuração por empresa (`getContentSettings`/`updateContentSettings`, upsert) e denúncias de leitor (`createPostReport` só em post da comunidade no ar, `listPostReports`, `resolvePostReport` idempotente). Cada decisão avisa `onCommunityPostReviewed` (só ids) e `onPostChanged`; a denúncia avisa `onPostReported`. `updatePost`, `publishPost`, `unpublishPost`, `saveAsTemplate`, `createFromTemplate` e `republishPost` passam a recusar post da comunidade com `CommunityPostReadOnlyError`. `openReportCount` vem de `post_reports` na lista e no detalhe do painel, numa consulta só. `PostStorePort.findPublicById` e novos métodos em `CommunityStorePort` (quem implementa a porta precisa acrescentá-los). A contagem `pendingReview` agora desembrulha o jsonb que o driver Bun SQL grava como string. Contracts: `listPostReportsQuerySchema` e `REPORT_STATUSES`.

---
"@adatechnology/content-contracts": minor
"@adatechnology/content-module": minor
"@adatechnology/content-ui": minor
---

Correções da revisão da comunidade (histórias dos hóspedes).

- content-module: nova edição parte da revisão aberta; aviso da revisão uma vez só; edição ao vivo descarta revisão antiga; arquivar post de hóspede pelo painel geral limpa a revisão e dispara os hooks da moderação; fila e contagem ignoram arquivados; gravação condicional (status + `updatedAt`, 409 `CONTENT_POST_STATE_CHANGED`) e `expectedUpdatedAt` opcional em aprovar/recusar e no lote; listar, ler e excluir o próprio post exigem só a sessão; coluna `terms_version` (migration 0003, aditiva) e opção `termsVersion` (padrão `'2'`) no envio e no hook; `GET /community/settings` para o hóspede; sitemap com as duas origens; teto de fotos em 24 h sob `pg_advisory_xact_lock`. `CommunityStorePort.recordImage` virou `recordImageWithDailyCap`.
- content-contracts: `PostStateChangedError`, `ActorRequiredError`, `approvePostSchema`, `expectedUpdatedAt` em recusar e no lote, `COMMUNITY_LINK_REL`, `isProtocolRelativeUrl`, `termsVersion` no evento de envio e na configuração.
- content-ui: aviso visível de publicação pública e termos com quatro itens; editor abre na edição pendente/recusada e mostra a nota; tela de moderação envia o `updatedAt` lido e avisa quando o post mudou; `MarkdownContent` com `linkRel` e bloqueio de `//host` para texto de hóspede; visualizador de fotos com teclado no `document`, foco preso e devolvido ao botão; abas de origem como `<nav>`; diálogo de fotos limitado ao que ainda cabe; fundo branco ao exportar JPEG; `CommunityLimits.moderation`.

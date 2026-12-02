---
'@adatechnology/content-ui': minor
---

Lista pública com as abas "Da casa" e "Dos hóspedes" (`isCommunityEnabled` no `publicApi`, aba em `?origem=hospedes` via `PostListPage` `origin`/`getListHref`). Cartão e página do post de hóspede mostram o selo "Hóspede", o nome de exibição e o mês da estadia. `PostPage` ganha o botão "Denunciar" (`reportPost` no `publicApi`) com janela de motivo (3 a 300 caracteres) e mensagens por erro (429, post indisponível). `listPublishedPosts` repassa `origin`; `RenderLinkProps` aceita `role` e `aria-selected`, que o `renderLink` do host deve repassar ao elemento.

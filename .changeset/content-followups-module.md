---
'@adatechnology/content-module': minor
'@adatechnology/content-contracts': minor
---

Contagens do painel por origem (`GET /posts/counts?origin=staff|community|all`, `countPosts.execute({ origin })`, padrão `staff`). Denúncias listadas com `post: { id, title, slug }` num join só (`PostReportWithPost`). 429 do limite diário com `Retry-After`; `ContentError` aceita `publicHeaders`.

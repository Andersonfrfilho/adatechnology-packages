---
'@adatechnology/content-module': patch
---

Lista do painel: o filtro `status=pending_review` agora traz também posts publicados da comunidade com edição pendente (mesma regra da contagem `pendingReview`, com a leitura tolerante do jsonb gravado como string), sempre restrito à origem `community`.

---
'@adatechnology/content-module': minor
---

Posts da comunidade, lado do hóspede: use cases de autor (sessão e elegibilidade a cada chamada), listar/ler/criar/editar/enviar/excluir o próprio post e upload de foto, com limite diário em janela móvel de 24 h (contagem e insert na mesma transação, sob trava por empresa e conta), fotos só da própria conta, modos de moderação `before`/`after`, edição de publicado como revisão pendente e exclusão anonimizada. Presentes só com `providers.communityAuthor` (upload também exige `imageStorage`); `providers.communityStore` troca a persistência. Novo `CommunityRepository` (Drizzle).

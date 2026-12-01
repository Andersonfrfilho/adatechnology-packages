---
'@adatechnology/conversations-ui': minor
---

Tela de conversa em notebook: o painel rola inteiro, a conversa mantém altura útil, o campo de resposta fica preso no rodapé e a conversa abre no fim (últimas mensagens). `ConversationContextPanel` ganha `density="compact"` (um item por linha, várias colunas, sem teto de altura) e só mostra o "✓ N" quando há item pendente. Os filtros de janela ficam mais estreitos para caber na coluna da lista.

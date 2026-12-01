---
'@adatechnology/conversations-ui': minor
---

Tela de conversa em notebook: o painel rola inteiro, a conversa mantém altura útil, o campo de resposta fica preso no rodapé e a conversa abre no fim (últimas mensagens). Em tela baixa (até 820 px de altura) a faixa de mensagens prontas dá lugar ao ⚡ do campo, o resumo nasce recolhido e o cabeçalho encolhe; abaixo de 680 px a linha de contadores some (`useIsShortScreen`). `ConversationContextPanel` ganha `density="compact"` (um item por linha, várias colunas, sem teto de altura) e só mostra o "✓ N" quando há item pendente. Os filtros de janela ficam mais estreitos para caber na coluna da lista. Novo `ItemPicker`: escolher vários itens com busca sem acento, "Marcar todos" (ou os da busca), volta à sugestão do host e etiqueta por item.

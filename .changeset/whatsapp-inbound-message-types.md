---
'@adatechnology/meta-whatsapp-contracts': minor
'@adatechnology/meta-whatsapp-module': minor
---

Mensagens de entrada que chegavam sem texto passam a ter texto legível no transcript e os dados no `payload`: reação ("Reagiu com 👍", `payload.reaction { messageId, emoji }`; tirar a reação = "Tirou a reação"), contato compartilhado ("👤 Nome · telefone", `payload.contacts`), mensagem não suportada (apagada, enquete, tipo novo: aviso, `payload.unsupported`), botão de template (texto do botão) e legenda de vídeo. O schema do webhook (`whatsAppMessageSchema`) ganha `reaction`, `contacts` e `errors`. Novas constantes `REACTION_REMOVED_CONTENT` e `UNSUPPORTED_MESSAGE_CONTENT`.

`sendTemplate` aceita `renderedBody` (texto do modelo com as variáveis): o transcript mostra o que o cliente leu, e não só o nome do modelo; o nome segue em `payload.templateName`.

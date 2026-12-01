---
'@adatechnology/conversations-ui': minor
---

Janela de 24 h fechada: o botão de enviar modelo abre a escolha do modelo da conversa quando o host implementa `listTemplates`. `listTemplates(conversationId?)` passa o id da conversa; o host devolve só os modelos que servem a ela, com `bodyText` já preenchido (o texto como o cliente vai ler). A atendente vê o texto, escolhe e envia; marketing aparece com etiqueta. Novo `ConversationTemplateModal`. Sem `listTemplates`, segue o envio do modelo padrão.

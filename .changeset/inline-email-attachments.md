---
'@adatechnology/notification-contracts': minor
'@adatechnology/notification-module': minor
'@adatechnology/email-provider': minor
---

Anexo de e-mail inline: `EmailAttachment.contentId` (opcional) faz o driver mandar o arquivo ligado ao `cid:` do HTML (Resend `contentId`, SMTP `cid`), e o módulo repassa o campo do payload ao driver. É o caminho da logo da empresa por `cid:` (sem base64 no corpo, sem rota pública).

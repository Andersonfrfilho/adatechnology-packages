---
'@adatechnology/meta-whatsapp-contracts': minor
'@adatechnology/meta-whatsapp-module': minor
---

Atribuição de anúncio "clique para o WhatsApp": `whatsAppMessageSchema` passa a manter `referral` (`whatsAppMessageReferralSchema` / `WhatsAppMessageReferral`, com `ctwa_clid`, tolerante a chaves novas da Meta), e o módulo ganha o hook `onReferralReceived({ companyId, referral, message, session, contact })` (tipo `InboundReferralParams`), chamado para toda mensagem com `referral`, também em atendimento humano.

---
'@adatechnology/scheduling-contracts': minor
'@adatechnology/beds24-channel-provider': minor
---

`ChannelBooking` ganha `guest?: { name?, email?, phone? }` (opcional): o contato do hóspede que o portal repassou. O provider da Beds24 passa a ler `firstName`/`lastName`, `email` e `mobile`/`phone` (celular primeiro), só quando a chave tem `bookings-personal:read`; nenhum outro campo pessoal é lido.

---
"@adatechnology/catalog-module": minor
---

A busca de produtos e de catálogos passa a ignorar acentos: "chale" acha "Chalé", "pao" acha "pão". A migration 0003 cria `catalog.immutable_unaccent` (baseada em `translate`, sem extensão) e troca os índices de trigrama de nome, marca e apelido por índices sobre a expressão sem acento.

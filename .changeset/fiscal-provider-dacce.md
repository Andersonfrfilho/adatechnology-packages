---
'@adatechnology/fiscal-provider': minor
---

DACCE em PDF e leitura da carta de correção da NF-e, sem quebra de API. Novos: `buildDaccePdf({ xml, compress? })` (PDF A4 com código de barras da chave, devolve `bytes`, `pageCount` e `mimeType`), `buildDacceSheet`, `parseCorrectionLetterXml` (ambiente `homologation | production | unknown`, protocolo, sequência, texto da correção, condições de uso, `cOrgao`, `cStat`; aceita `procEventoNFe` ou `evento` avulso, com ou sem namespace e rejeita DOCTYPE/ENTITY), `CorrectionLetterXmlError` (`CORRECTION_LETTER_XML_INVALID`) e o desenhista genérico `drawFiscalSheet` com os tipos `FiscalSheet*` (seções em grade de 12 colunas, reutilizável por outros documentos auxiliares). Nova dependência: `bwip-js`.

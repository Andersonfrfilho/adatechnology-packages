---
'@adatechnology/fiscal-provider': minor
---

NFS-e Nacional: `renderNfseNacionalDanfse({ xml, logo?, notice?, accentColor? })` gera o PDF (DANFSe) a partir do XML autorizado, no desenho do portal — cabeçalho com logo da empresa, QR de consulta pública, faixa de identificação e seções em caixas. `parseNfseNacionalXmlForDanfse` expõe a leitura do XML. O ambiente vem do `tpAmb` do DPS (não de `ambGer`); IBS/CBS só aparece quando o XML o traz.

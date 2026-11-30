---
'@adatechnology/fiscal-provider': patch
---

NFS-e Nacional: em `environment: 'producao'` o DPS sai no esquema `DPS_v1.00` (`versao="1.00"`, sem `finNFSe`, `indDest`, `IBSCBS` nem `cNBS`), que é o que a produção real valida (`E1235`). O XML gerado valida limpo contra o XSD 1.00. Homologação (produção restrita) segue no 1.01; `camposReformaTributaria` força o 1.01.

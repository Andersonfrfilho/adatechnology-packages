---
'@adatechnology/fiscal-provider': patch
---

NFS-e Nacional: em `environment: 'producao'` o DPS não leva mais `finNFSe`, `indDest` nem o grupo `IBSCBS`, que o esquema da produção real recusa com `E1235`. Novo `camposReformaTributaria` para forçar o comportamento. Em homologação nada muda.

---
'@adatechnology/fiscal-provider': patch
---

DANFSe da NFS-e Nacional: o bloco "Tomador do serviço" imprime o endereço da DPS (logradouro, número, complemento, bairro, código IBGE e CEP). Antes só saía razão social e CNPJ, e o PDF parecia sem endereço mesmo com o XML completo. O XML não traz nome de município nem UF do tomador, então sai o código IBGE. `taker.address` entra no documento lido, vazio quando a DPS não tem `<end>`.

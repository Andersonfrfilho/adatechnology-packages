# CLAUDE.md — @adatechnology/stock-mcp

Servidor MCP (stdio) de estoque sobre HTTP. Uso e configuração: `README.md`.

- **Fala com a API, nunca com o banco.** A empresa vem do token (ou de `STOCK_API_HEADERS`, quando a API aceita
  `x-company-id`), e a autorização é da API. Não acrescentar acesso direto ao Postgres.
- **stdout é do protocolo.** Log só no stderr, e nunca com token, senha ou corpo de resposta.
- **Formato** das rotas do `@adatechnology/stock-module` (`/levels`, `/batches`, `/reports/losses`, `/losses`,
  `/batches/expired/write-offs`, `/suppliers`, `/ingredients/:id/suppliers`, `/purchases/last-prices`), envelope
  `{ data }` e lista `{ data, pagination }`. Mudar rota lá exige mudar aqui.
- Ferramenta nova de escrita fica em `registerWriteTools` (não é registrada com `STOCK_MCP_READ_ONLY`).
- Quantidade digitada passa por `toApiQuantity` (pt-BR e ponto); insumo por nome passa por `resolveIngredient`; dia
  civil vira instante pelo `startOfCivilDay` no `STOCK_TIME_ZONE`.
- Não decide compra: só lê o que uma sugestão de compra precisa (abaixo do mínimo, último preço, preferidos).

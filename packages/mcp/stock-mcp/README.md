# @adatechnology/stock-mcp

Servidor MCP de **estoque**. Deixa o Claude (Claude Code, Claude Desktop ou qualquer cliente MCP) consultar e registrar
pelo estoque do seu produto: "o que está abaixo do mínimo?", "o que vence esta semana?", "quanto perdi este mês e com
o quê?", "caiu 2 kg de farinha", "baixa os lotes vencidos", "quanto paguei da última vez e de quem?".

Ele **fala com a API, nunca com o banco**: autorização, empresa e auditoria continuam sendo da API, e o assistente só
enxerga o que o usuário do token enxerga. Funciona com qualquer API que exponha as rotas do
[`@adatechnology/stock-module`](../../backend/stock-module) 0.2 ou mais nova.

## Ferramentas

| Ferramenta | O que faz | Rota |
|---|---|---|
| `list_stock_levels` | saldos, abaixo do mínimo primeiro (`belowMinimum`) | `GET /levels` |
| `list_expiring_batches` | lotes com saldo vencendo na janela (padrão 7 dias), por insumo | `GET /batches?expiringWithinDays=` |
| `get_losses_report` | perdas e diferenças de inventário em dinheiro: total, por categoria, por insumo, tendência | `GET /reports/losses` |
| `list_suppliers` | fornecedores (busca, só ativos) | `GET /suppliers` |
| `list_last_purchase_prices` | último custo pago e data por insumo e fornecedor, e os preferidos do insumo | `GET /purchases/last-prices`, `GET /ingredients/:id/suppliers` |
| `record_stock_loss` | registra perda com categoria e motivo (lote dado ou os que vencem antes) | `POST /losses` |
| `write_off_expired_batches` | baixa como perda o saldo de um lote vencido ou de todos (idempotente) | `POST /batches/expired/write-offs` |

Com `STOCK_MCP_READ_ONLY=true` só as cinco primeiras são registradas. Insumo pode ir por id ou por nome (sem acento, ou
um trecho que só um insumo tenha); quantidade aceita `1,5` ou `1.5`. Datas do relatório são dias civis no
`STOCK_TIME_ZONE` (o último dia entra inteiro).

## Configuração

| Variável | Obrigatória | Exemplo |
|---|---|---|
| `STOCK_API_BASE_URL` | sim | `https://api.minhaempresa.com/v1/stock` (onde o host montou as rotas) |
| `STOCK_API_TOKEN` | um dos dois | token Bearer fixo |
| `STOCK_OAUTH_TOKEN_URL` + `STOCK_OAUTH_CLIENT_ID` | um dos dois | `https://sso…/realms/x/protocol/openid-connect/token` |
| `STOCK_OAUTH_CLIENT_SECRET` | não | client confidencial |
| `STOCK_OAUTH_USERNAME` + `STOCK_OAUTH_PASSWORD` | não | grant `password` (usuário da empresa) |
| `STOCK_OAUTH_REFRESH_TOKEN` | não | grant `refresh_token` (sem usuário e senha, cai em `client_credentials`) |
| `STOCK_API_HEADERS` | não | `{"x-company-id":"…"}` |
| `STOCK_TIME_ZONE` | não | `America/Sao_Paulo` (padrão) |
| `STOCK_CURRENCY` | não | `BRL` (padrão) |
| `STOCK_MCP_READ_ONLY` | não | `true` |
| `STOCK_API_TIMEOUT_MS` | não | `20000` (padrão) |

O token é renovado sozinho antes de vencer (e uma vez num 401). Nada de token ou senha vai para log. Escopos do
`stock-module`: `stock:read` para as de leitura, `stock:write` para registrar perda e baixar vencido.

## Adicionar no Claude Code

```bash
claude mcp add stock \
  -e STOCK_API_BASE_URL=https://api.minhaempresa.com/v1/stock \
  -e STOCK_API_TOKEN="$STOCK_API_TOKEN" \
  -e STOCK_MCP_READ_ONLY=true \
  -- npx -y @adatechnology/stock-mcp
```

Ou num `.mcp.json` do projeto (sem segredo no arquivo: use `${VAR}` do ambiente):

```json
{
  "mcpServers": {
    "stock": {
      "command": "npx",
      "args": ["-y", "@adatechnology/stock-mcp"],
      "env": {
        "STOCK_API_BASE_URL": "https://api.minhaempresa.com/v1/stock",
        "STOCK_API_TOKEN": "${STOCK_API_TOKEN}"
      }
    }
  }
}
```

## Desenvolvimento

```bash
pnpm --filter @adatechnology/stock-mcp test
pnpm --filter @adatechnology/stock-mcp build
STOCK_API_BASE_URL=… STOCK_API_TOKEN=… bun src/main.ts
```

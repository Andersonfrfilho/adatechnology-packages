/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Entrada do binário. O transporte é stdio: **nada além do protocolo vai para o stdout**. Log vai para o stderr,
 * e nunca com token ou senha.
 */
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio'

import { SERVER_NAME, parseEnvironment } from './stock-mcp.constant'
import { createStockMcpServer } from './server'

async function main(): Promise<void> {
  const environment = parseEnvironment(process.env)
  const server = createStockMcpServer(environment)
  await server.connect(new StdioServerTransport())
  console.error(
    `[${SERVER_NAME}] pronto (${new URL(environment.STOCK_API_BASE_URL).host}${environment.STOCK_MCP_READ_ONLY ? ', só leitura' : ''})`,
  )
}

main().catch((error: unknown) => {
  console.error(`[${SERVER_NAME}] falhou ao iniciar:`, error instanceof Error ? error.message : error)
  process.exit(1)
})

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Sobe o binário de verdade por stdio e fala o protocolo: prova que as cinco ferramentas estão registradas, que
 * respondem e que o stdout só carrega JSON-RPC (nenhum log solto).
 */
import { describe, expect, it } from 'bun:test'
import { spawn } from 'node:child_process'
import { join } from 'node:path'

type JsonRpc = { id?: number; result?: { tools?: { name: string }[]; content?: { text: string }[]; isError?: boolean } }

function runSession(
  requests: object[],
  env: Record<string, string> = {},
): Promise<{ stdout: string[]; stderr: string; code: number | null }> {
  return new Promise((resolve) => {
    const child = spawn('bun', [join(import.meta.dir, 'main.ts')], { env: { ...process.env, ...env } })
    const stdout: string[] = []
    let stderr = ''
    let buffer = ''
    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      stdout.push(...lines.filter(Boolean))
    })
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.on('close', (code) => resolve({ stdout, stderr, code }))
    for (const request of requests) child.stdin.write(`${JSON.stringify(request)}\n`)
    setTimeout(() => child.stdin.end(), 1500)
  })
}

const initialize = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'teste', version: '0' } },
}
const initialized = { jsonrpc: '2.0', method: 'notifications/initialized' }
const call = (id: number, name: string, args: object) => ({
  jsonrpc: '2.0',
  id,
  method: 'tools/call',
  params: { name, arguments: args },
})

describe('servidor stdio', () => {
  it('lista as cinco ferramentas e responde cada uma sem sujar o stdout', async () => {
    const { stdout, stderr } = await runSession([
      initialize,
      initialized,
      { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
      call(3, 'validate_tax_id', { taxId: '529.982.247-25' }),
      call(4, 'nfse_nacional_explain_error', { error: 'E0014' }),
      call(5, 'nfse_nacional_checklist', { cnpjPrestador: '11222333000181' }),
      call(6, 'nfse_nacional_describe_flow', {}),
      call(7, 'nfse_nacional_preview_dps', {
        cnpjPrestador: '11222333000181',
        codigoMunicipioEmissor: '3550308',
        opcaoSimplesNacional: '3',
        numeroDps: '1',
        dataEmissao: '2026-12-10T15:00:00Z',
        tomador: { documento: '', nome: 'Fulano' },
        servico: {
          codigoTributacaoNacional: '090101',
          codigoNbs: '105011900',
          descricao: 'Hospedagem',
          codigoMunicipioPrestacao: '3550308',
          valor: 100,
        },
      }),
    ])

    const messages = stdout.map((line) => JSON.parse(line) as JsonRpc)
    const byId = (id: number) => messages.find((message) => message.id === id)?.result

    expect(
      byId(2)
        ?.tools?.map((tool) => tool.name)
        .sort(),
    ).toEqual([
      'nfse_nacional_checklist',
      'nfse_nacional_describe_flow',
      'nfse_nacional_explain_error',
      'nfse_nacional_preview_dps',
      'validate_tax_id',
    ])
    expect(byId(3)?.content?.[0]?.text).toContain('"valid": true')
    expect(byId(4)?.content?.[0]?.text).toContain('terceiros')
    expect(byId(5)?.content?.[0]?.text).toContain('"pronto": false')
    expect(byId(6)?.content?.[0]?.text).toContain('FLUXO NFS-e NACIONAL')
    expect(byId(7)?.isError).toBe(true)
    expect(byId(7)?.content?.[0]?.text).toContain('tomador.documento')
    expect(stderr).toContain('pronto (offline')
  })

  it('ambiente inválido falha ao iniciar, nomeando a variável', async () => {
    const { stderr, code } = await runSession([], { NFSE_NACIONAL_DEFAULT_ENVIRONMENT: 'prod' })
    expect(code).toBe(1)
    expect(stderr).toContain('NFSE_NACIONAL_DEFAULT_ENVIRONMENT')
  })
})

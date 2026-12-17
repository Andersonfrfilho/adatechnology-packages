/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Configuração do servidor, validada no boot.
 *
 * Este servidor é offline e não recebe segredo: não há certificado, senha nem chamada à rede do governo.
 * A única opção é o ambiente padrão das ferramentas, e mesmo ele é validado aqui para que um valor
 * errado (ex.: `prod`) falhe ao iniciar em vez de gerar uma DPS de ambiente trocado.
 */

import { z } from 'zod'

export const SERVER_NAME = 'ada-fiscal-provider'
export const SERVER_VERSION = '0.1.0'

const environmentSchema = z.object({
  /** Ambiente usado pelas ferramentas quando o agente não informa `environment`. */
  NFSE_NACIONAL_DEFAULT_ENVIRONMENT: z.enum(['homologacao', 'producao']).default('homologacao'),
})

export type ServerEnvironment = z.infer<typeof environmentSchema>

export function parseEnvironment(source: NodeJS.ProcessEnv): ServerEnvironment {
  const parsed = environmentSchema.safeParse(source)

  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
    throw new Error(`Configuração inválida do ${SERVER_NAME} — ${details}`)
  }

  return Object.freeze(parsed.data)
}

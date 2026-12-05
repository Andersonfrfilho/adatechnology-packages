/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export const INFRA_RESTART_POLICY_TYPE = {
  NEVER: 'NEVER',
  ON_FAILURE: 'ON_FAILURE',
  ALWAYS: 'ALWAYS',
} as const
export type InfraRestartPolicyType = (typeof INFRA_RESTART_POLICY_TYPE)[keyof typeof INFRA_RESTART_POLICY_TYPE]

/**
 * Agenda de "pausa" de serviço com cron do provedor: 29 de fevereiro, às 00:00. O provedor recusa
 * remover a agenda (sem ela o serviço roda direto) e parar o deployment não impede o próximo disparo,
 * então desligar um cron troca a agenda por esta e o ligar devolve a original.
 */
export const INFRA_CRON_PAUSED_SCHEDULE = '0 0 29 2 *'
export const INFRA_CRON_SCHEDULE_KEY_PREFIX = 'infra:cron-schedule:'

export const INFRA_RESTART_POLICY_KEY_PREFIX = 'infra:restart-policy:'

// Quem desligou precisa lembrar a política original por tempo de sobra até o próximo ligar.
export const INFRA_RESTART_POLICY_TTL_SECONDS = 90 * 24 * 60 * 60

/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type {
  InfraRestartPolicy,
  InfraServiceReference,
  SetCronScheduleParams,
  SetRestartPolicyParams,
} from './infraRestartPolicy.types'
import type { InfraPricing } from '../infraUsage.constant'
import type { InfraAccessStatus } from '../infra.constant'
import type {
  GetEnvironmentServicesParams,
  GetUsageParams,
  RedeployServiceParams,
  RestartDeploymentParams,
  RemoveDeploymentParams,
  StopDeploymentParams,
} from './infraGateway.types'
import type {
  InfraBillingCycle,
  InfraEstimatedUsageRow,
  InfraProject,
  InfraServiceInstance,
  InfraUsageRow,
} from './infraInventory.types'

export interface InfraGatewayInterface {
  /** Tabela de preço do provedor: o cálculo de custo é do módulo, o preço é de quem cobra. */
  readonly pricing: InfraPricing
  listInventory(): Promise<readonly InfraProject[]>
  /** Leitura de um ambiente só, sem cache: a espera dos bancos depende do estado de agora. */
  getEnvironmentServices(params: GetEnvironmentServicesParams): Promise<readonly InfraServiceInstance[]>
  stopDeployment(params: StopDeploymentParams): Promise<void>
  /** Derruba o deployment de vez. Serve de segunda tentativa quando parar não derruba o serviço (política de reinício, por exemplo). */
  removeDeployment(params: RemoveDeploymentParams): Promise<void>
  /** Política de reinício do serviço: é ela que faz um banco voltar sozinho depois de parado. */
  getRestartPolicy(reference: InfraServiceReference): Promise<InfraRestartPolicy>
  setRestartPolicy(params: SetRestartPolicyParams): Promise<void>
  /** Agenda cron do serviço no provedor; `null` quando o serviço não é um cron. */
  getCronSchedule(reference: InfraServiceReference): Promise<string | null>
  setCronSchedule(params: SetCronScheduleParams): Promise<void>
  restartDeployment(params: RestartDeploymentParams): Promise<void>
  redeployService(params: RedeployServiceParams): Promise<void>
  getBillingCycle(): Promise<InfraBillingCycle>
  getUsage(params: GetUsageParams): Promise<readonly InfraUsageRow[]>
  getEstimatedUsage(): Promise<readonly InfraEstimatedUsageRow[]>
  /** Nao lanca: qualquer falha vira um status. */
  verifyAccess(): Promise<InfraAccessStatus>
}

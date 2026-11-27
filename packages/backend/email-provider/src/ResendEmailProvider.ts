/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { ConfigMissingError, EMAIL_DRIVER } from '@adatechnology/notification-contracts'
import type { DeliveryAttemptResult, EmailDriverPort, SendEmailParams } from '@adatechnology/notification-contracts'

import { AttachmentFetchError, fetchAttachments } from './fetchAttachments'
import type { ResendClientLike, ResendSendResult } from './ResendClient'

export type ResendEmailProviderConfig = {
  readonly from: string
  readonly apiKey?: string
  /** Injeção de teste — presente, o `resend` real nunca é importado. */
  readonly client?: ResendClientLike
}

// error.name documentado pela Resend (RESEND_ERROR_CODE_KEY). Sem sinal de "endereço não existe"
// — bounce é sempre assíncrono, via webhook (spec §11, "delivered é assimétrico").
const RETRIABLE_NAMES = new Set([
  'rate_limit_exceeded',
  'monthly_quota_exceeded',
  'daily_quota_exceeded',
  'internal_server_error',
  'application_error',
])

// A Resend só aceita letras ASCII, números, `_` e `-` em nome e valor de tag (máx. 256).
const TAG_INVALID_CHARACTERS = /[^A-Za-z0-9_-]/g
const TAG_MAX_LENGTH = 256

function toResendTags(tags: SendEmailParams['tags']): { name: string; value: string }[] {
  return Object.entries(tags ?? {}).map(([name, value]) => ({
    name: name.replace(TAG_INVALID_CHARACTERS, '_').slice(0, TAG_MAX_LENGTH),
    value: value.replace(TAG_INVALID_CHARACTERS, '_').slice(0, TAG_MAX_LENGTH),
  }))
}

function classifyResendError(error: NonNullable<ResendSendResult['error']>): DeliveryAttemptResult {
  if (error.statusCode === 429 || (error.statusCode !== null && error.statusCode >= 500)) {
    return { outcome: 'retriable', errorCode: error.name }
  }
  if (RETRIABLE_NAMES.has(error.name)) return { outcome: 'retriable', errorCode: error.name }
  return { outcome: 'permanent', errorCode: error.name }
}

async function initResendClient(config: ResendEmailProviderConfig): Promise<ResendClientLike> {
  if (!config.apiKey) throw new ConfigMissingError('apiKey')

  const { Resend } = await import('resend')
  return new Resend(config.apiKey)
}

export function createResendEmailProvider(config: ResendEmailProviderConfig): EmailDriverPort {
  let clientPromise: Promise<ResendClientLike> | undefined

  function resolveClient(): Promise<ResendClientLike> {
    if (config.client) return Promise.resolve(config.client)
    clientPromise ??= initResendClient(config)
    return clientPromise
  }

  return {
    driver: EMAIL_DRIVER.RESEND,
    async send(params: SendEmailParams): Promise<DeliveryAttemptResult> {
      const client = await resolveClient()

      // Anexo antes da chamada: o Resend leva o arquivo dentro do JSON, entao sem os bytes nao ha o
      // que enviar. `retriable` porque a causa costuma ser assinatura vencida ou storage fora.
      let attachments
      try {
        attachments = await fetchAttachments(params.attachments)
      } catch (error) {
        if (error instanceof AttachmentFetchError) return { outcome: 'retriable', errorCode: error.errorCode }
        throw error
      }

      const result = await client.emails.send({
        from: config.from,
        to: params.to,
        subject: params.subject,
        html: params.html,
        text: params.text,
        replyTo: params.replyTo,
        ...(params.tags && Object.keys(params.tags).length > 0 ? { tags: toResendTags(params.tags) } : {}),
        ...(params.headers && Object.keys(params.headers).length > 0 ? { headers: { ...params.headers } } : {}),
        ...(attachments.length > 0
          ? {
              attachments: attachments.map((attachment) => ({
                filename: attachment.filename,
                content: Buffer.from(attachment.content).toString('base64'),
                contentType: attachment.contentType,
                ...(attachment.contentId ? { contentId: attachment.contentId } : {}),
              })),
            }
          : {}),
      })

      if (result.error) return classifyResendError(result.error)
      return { outcome: 'sent', providerMessageId: result.data?.id }
    },
  }
}

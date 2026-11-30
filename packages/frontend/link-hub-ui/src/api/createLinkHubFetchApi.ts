/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CreateLinkInput, HubLink, PublicHubLink, UpdateLinkInput } from '@adatechnology/link-hub-contracts'

import type { LinkHubAdminApi, LinkHubPublicApi } from './linkHubApi.types'

export type CreateLinkHubFetchApiParams = {
  /** Where the module routes are mounted, e.g. `/v1/link-hub`. */
  readonly baseUrl: string
  /** Bearer token for the admin routes; may refresh it. */
  readonly getAccessToken?: () => Promise<string | undefined> | string | undefined
  readonly fetch?: typeof fetch
}

export class LinkHubApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message)
    this.name = 'LinkHubApiError'
  }
}

async function readError(response: Response): Promise<LinkHubApiError> {
  const body = (await response.json().catch(() => undefined)) as
    | { error?: { code?: string; message?: string } }
    | undefined
  return new LinkHubApiError(body?.error?.message ?? `HTTP ${response.status}`, response.status, body?.error?.code)
}

export function createLinkHubFetchApi(params: CreateLinkHubFetchApiParams): LinkHubAdminApi & LinkHubPublicApi {
  const base = params.baseUrl.replace(/\/$/, '')
  const doFetch = params.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init))

  async function request<TData>(path: string, init: RequestInit = {}): Promise<TData> {
    const token = await params.getAccessToken?.()
    const response = await doFetch(`${base}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    })
    if (!response.ok) throw await readError(response)
    if (response.status === 204) return undefined as TData
    return ((await response.json()) as { data: TData }).data
  }

  const send = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) })

  return {
    listLinks: () => request<HubLink[]>('/links'),
    createLink: (input: CreateLinkInput) => request<HubLink>('/links', send('POST', input)),
    updateLink: ({ id, input }: { id: string; input: UpdateLinkInput }) =>
      request<HubLink>(`/links/${encodeURIComponent(id)}`, send('PATCH', input)),
    removeLink: (id: string) => request<void>(`/links/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    reorderLinks: (ids: readonly string[]) => request<void>('/links/order', send('PUT', { ids })),
    listPublicLinks: (locale?: string) =>
      request<PublicHubLink[]>(`/public/links${locale ? `?lang=${encodeURIComponent(locale)}` : ''}`),
    recordClick: (id: string) => {
      const url = `${base}/public/links/${encodeURIComponent(id)}/clicks`
      // sendBeacon survives the page leaving; keepalive fetch is the fallback.
      if (typeof navigator !== 'undefined' && navigator.sendBeacon?.(url)) return
      void doFetch(url, { method: 'POST', keepalive: true }).catch(() => undefined)
    },
  }
}

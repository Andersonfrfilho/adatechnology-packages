/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useContentAdminApi } from '../providers/ContentProvider'
import { useAsyncResource } from './useAsyncResource'

/**
 * Posts de hóspedes esperando a equipe (`countPosts().pendingReview`), para o badge do menu do host.
 * `undefined` enquanto carrega ou quando a API não conta. Mude `reloadKey` para recontar.
 */
export function usePendingReviewCount(reloadKey = 0): number | undefined {
  const api = useContentAdminApi()
  const counts = useAsyncResource(
    () => (api.countPosts ? api.countPosts() : Promise.resolve(undefined)),
    `pending-review-count-${reloadKey}`,
  )
  return counts.data?.pendingReview
}

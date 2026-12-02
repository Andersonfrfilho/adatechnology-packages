/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Monta o módulo real sobre o dublê em memória e um relógio controlável — usado pelos testes de
 * use-case e de rota. Não é exportado pelo pacote.
 */

import type {
  CommunityAuthorPort,
  ContentHooks,
  ContentImageStoragePort,
  ContentModuleConfig,
  LoggerPort,
} from '@adatechnology/content-contracts'

import { createContentModule, type ContentModule } from '../ContentModule'
import { createInMemoryCommunityStore } from './inMemoryCommunityStore'
import { createInMemoryPostStore } from './inMemoryPostStore'
import { createInMemoryRecurrenceStore } from './inMemoryRecurrenceStore'

export type TestClock = { now(): Date; set(iso: string): void; advanceMinutes(minutes: number): void }

export function createTestClock(iso = '2026-11-20T12:00:00.000Z'): TestClock {
  let current = new Date(iso)
  return {
    now: () => new Date(current),
    set: (value) => {
      current = new Date(value)
    },
    advanceMinutes: (minutes) => {
      current = new Date(current.getTime() + minutes * 60_000)
    },
  }
}

export function buildTestModule(
  params: {
    config?: ContentModuleConfig
    hooks?: ContentHooks
    imageStorage?: ContentImageStoragePort
    communityAuthor?: CommunityAuthorPort
    logger?: LoggerPort
  } = {},
): {
  module: ContentModule
  store: ReturnType<typeof createInMemoryPostStore>
  recurrenceStore: ReturnType<typeof createInMemoryRecurrenceStore>
  communityStore: ReturnType<typeof createInMemoryCommunityStore>
  clock: TestClock
} {
  const store = createInMemoryPostStore()
  const recurrenceStore = createInMemoryRecurrenceStore()
  const communityStore = createInMemoryCommunityStore(store)
  const clock = createTestClock()
  const module = createContentModule({
    ...(params.config ? { config: params.config } : {}),
    ...(params.hooks ? { hooks: params.hooks } : {}),
    providers: {
      postStore: store,
      recurrenceStore,
      communityStore,
      clock,
      ...(params.imageStorage ? { imageStorage: params.imageStorage } : {}),
      ...(params.communityAuthor ? { communityAuthor: params.communityAuthor } : {}),
      ...(params.logger ? { logger: params.logger } : {}),
    },
  })
  return { module, store, recurrenceStore, communityStore, clock }
}

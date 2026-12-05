/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe } from 'bun:test'

import { createInMemorySavedCardStore } from '../testing/savedCardTesting'
import { registerSavedCardScenarios } from './savedCardsScenarios'

describe('SavedCardsModule (memória)', () => {
  registerSavedCardScenarios(() => createInMemorySavedCardStore())
})

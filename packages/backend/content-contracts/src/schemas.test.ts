/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import {
  communityDisplayNameSchema,
  listPostsQuerySchema,
  listPublishedPostsQuerySchema,
  submitCommunityPostSchema,
} from './schemas'

describe('communityDisplayNameSchema', () => {
  it.each(['a@b.com', '11999998888', 'http://x', 'Maria 12345', 'a'])('recusa %p', (value) => {
    expect(communityDisplayNameSchema.safeParse(value).success).toBe(false)
  })

  it('aceita nome comum e apara espaços', () => {
    expect(communityDisplayNameSchema.parse('  Maria S.  ')).toBe('Maria S.')
    expect(communityDisplayNameSchema.safeParse('Quarto 1234').success).toBe(true)
  })
})

describe('origin nas listas', () => {
  it('o padrão é staff: o consumidor atual vê o mesmo de antes', () => {
    expect(listPostsQuerySchema.parse({}).origin).toBe('staff')
    expect(listPublishedPostsQuerySchema.parse({}).origin).toBe('staff')
  })

  it('aceita community e all, recusa o resto', () => {
    expect(listPublishedPostsQuerySchema.parse({ origin: 'all' }).origin).toBe('all')
    expect(listPostsQuerySchema.safeParse({ origin: 'x' }).success).toBe(false)
  })
})

describe('submitCommunityPostSchema', () => {
  it('exige o booleano e recusa campo extra', () => {
    expect(submitCommunityPostSchema.safeParse({}).success).toBe(false)
    expect(submitCommunityPostSchema.safeParse({ termsAccepted: true, status: 'published' }).success).toBe(false)
  })
})

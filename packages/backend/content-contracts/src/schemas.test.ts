/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import {
  approvePostSchema,
  bulkModerationSchema,
  communityDisplayNameSchema,
  rejectPostSchema,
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

describe('expectedUpdatedAt na moderação', () => {
  const stamp = '2026-12-02T10:00:00.000Z'
  const id = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'

  it('aprovar aceita corpo vazio ou só com o instante lido; recusa data inválida e campo estranho', () => {
    expect(approvePostSchema.parse({})).toEqual({})
    expect(approvePostSchema.parse({ expectedUpdatedAt: stamp }).expectedUpdatedAt).toBe(stamp)
    expect(approvePostSchema.safeParse({ expectedUpdatedAt: 'ontem' }).success).toBe(false)
    expect(approvePostSchema.safeParse({ status: 'published' }).success).toBe(false)
  })

  it('recusar e o lote carregam o instante de forma opcional (cliente antigo continua valendo)', () => {
    expect(rejectPostSchema.parse({ note: 'ajuste' }).expectedUpdatedAt).toBeUndefined()
    expect(rejectPostSchema.parse({ note: 'ajuste', expectedUpdatedAt: stamp }).expectedUpdatedAt).toBe(stamp)
    expect(bulkModerationSchema.parse({ action: 'approve', ids: [id] }).expectedUpdatedAt).toBeUndefined()
    expect(
      bulkModerationSchema.parse({ action: 'approve', ids: [id], expectedUpdatedAt: { [id]: stamp } })
        .expectedUpdatedAt,
    ).toEqual({ [id]: stamp })
  })
})

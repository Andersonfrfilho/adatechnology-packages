/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Os hashes fixos foram gerados fora do Bun (argon2-cffi e bcrypt do Python): o `argon2` do npm que o
 * comandada usa grava `m=65536,t=3,p=4`, e o Bun precisa verificá-los sem rebaixar.
 */
import { describe, expect, test } from 'bun:test'

import { CryptographyConfigurationError, CryptographyInputError, createCryptography, createPasswords } from '../src'

const COMANDADA_ARGON2 =
  '$argon2id$v=19$m=65536,t=3,p=4$YdyxdbHanS3xoRS8tSO7XQ$+QhrwAh8KyswPqPjBvKVi4xCIOBx/EJ5OmdTxoiAjQM'
const WEAK_ARGON2 = '$argon2id$v=19$m=19456,t=2,p=1$esrFj3FNluBQiwxXMcYahg$znwhkNUMGKFF00E1kQpOSUsctduCWI7mdby3dconvUQ'
const OLD_BCRYPT = '$2b$10$Av21AiY8HW7b3Gyw4ltY9.rrl6bodyuxDTG.pVMuMPWmNNt2LLQmu'

const passwords = createPasswords()

describe('passwords: argon2id', () => {
  test('hash novo sai em argon2id com o custo configurado e confere', async () => {
    const hash = await passwords.hash('senha-correta')
    expect(hash).toStartWith('$argon2id$v=19$m=65536,t=2,')
    expect(hash).not.toContain('senha-correta')
    expect(await passwords.verify({ hash, password: 'senha-correta' })).toEqual({ valid: true, needsRehash: false })
    expect(await passwords.verify({ hash, password: 'senha-errada' })).toEqual({ valid: false })
  })

  test('dois hashes da mesma senha são diferentes (sal)', async () => {
    expect(await passwords.hash('mesma')).not.toBe(await passwords.hash('mesma'))
  })

  test('hash do argon2 do npm (comandada, p=4, t=3) confere e não é rebaixado', async () => {
    expect(await passwords.verify({ hash: COMANDADA_ARGON2, password: 'senha-comandada' })).toEqual({
      valid: true,
      needsRehash: false,
    })
  })

  test('hash mais fraco que a configuração pede rehash', async () => {
    expect(await passwords.verify({ hash: WEAK_ARGON2, password: 'senha-fraca' })).toEqual({
      valid: true,
      needsRehash: true,
    })
    const weakConfig = createPasswords({ memoryCost: 19_456, timeCost: 2 })
    expect(await weakConfig.verify({ hash: WEAK_ARGON2, password: 'senha-fraca' })).toEqual({
      valid: true,
      needsRehash: false,
    })
  })

  test('subir o custo faz os hashes de antes pedirem rehash', async () => {
    const before = await createPasswords({ timeCost: 2 }).hash('x-senha')
    expect(await createPasswords({ timeCost: 3 }).verify({ hash: before, password: 'x-senha' })).toEqual({
      valid: true,
      needsRehash: true,
    })
  })

  test('bcrypt antigo confere e sempre pede rehash', async () => {
    expect(await passwords.verify({ hash: OLD_BCRYPT, password: 'senha-antiga' })).toEqual({
      valid: true,
      needsRehash: true,
    })
    expect(await passwords.verify({ hash: OLD_BCRYPT, password: 'outra' })).toEqual({ valid: false })
  })

  test('senha errada em hash fraco não diz nada sobre rehash', async () => {
    expect(await passwords.verify({ hash: WEAK_ARGON2, password: 'errada' })).toEqual({ valid: false })
  })

  test('hash desconhecido ou corrompido é inválido, nunca exceção', async () => {
    for (const hash of ['', 'texto', '$argon2id$v=19$m=65536,t=2,p=1$quebrado', '$1$md5$abc', 'sha256:abc']) {
      expect(await passwords.verify({ hash, password: 'qualquer' })).toEqual({ valid: false })
    }
  })
})

describe('passwords: entradas e configuração', () => {
  test('senha vazia ou gigante é erro de entrada', async () => {
    await expect(passwords.hash('')).rejects.toBeInstanceOf(CryptographyInputError)
    await expect(passwords.hash('a'.repeat(1_025))).rejects.toBeInstanceOf(CryptographyInputError)
    await expect(passwords.verify({ hash: WEAK_ARGON2, password: '' })).rejects.toBeInstanceOf(CryptographyInputError)
  })

  test('custo abaixo do piso da OWASP é recusado', () => {
    for (const config of [{ memoryCost: 8_192 }, { timeCost: 1 }, { memoryCost: 19_456.5 }, { timeCost: 11 }]) {
      expect(() => createPasswords(config)).toThrow(CryptographyConfigurationError)
    }
  })

  test('erro de entrada não carrega a senha', async () => {
    const giant = `segredo-${'a'.repeat(1_100)}`
    const error = await passwords.hash(giant).catch((caught: unknown) => caught)
    expect(String(error)).not.toContain('segredo-')
  })

  test('createCryptography expõe passwords', async () => {
    const crypto = createCryptography({ passwords: { memoryCost: 19_456 } })
    const hash = await crypto.passwords.hash('pela-fachada')
    expect(hash).toStartWith('$argon2id$v=19$m=19456,t=2,')
    expect(await crypto.passwords.verify({ hash, password: 'pela-fachada' })).toEqual({
      valid: true,
      needsRehash: false,
    })
  })
})

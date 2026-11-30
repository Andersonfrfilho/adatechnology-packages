import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts', 'src/schema/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  shims: true,
  async onSuccess() {
    const { cp, mkdir, readdir } = await import('node:fs/promises')
    const entries = await readdir('src/migrations', { recursive: true }).catch(() => {
      throw new Error('exchange-rates-module: src/migrations ausente — rode `pnpm db:generate` antes de buildar')
    })
    if (!entries.some((entry) => entry.endsWith('.sql'))) {
      throw new Error('exchange-rates-module: src/migrations sem nenhum .sql — rode `pnpm db:generate`')
    }
    await mkdir('dist/migrations', { recursive: true })
    await cp('src/migrations', 'dist/migrations', { recursive: true })
  },
})

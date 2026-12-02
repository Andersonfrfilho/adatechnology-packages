import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts', 'src/testing/index.ts'],
  format: ['esm', 'cjs'],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  // runMigrations.ts usa __dirname para achar migrations/ ao lado do dist.
  shims: true,
  // Duas pastas, uma por formato de migrator do drizzle (ver `runMigrations.ts`); `rm -rf` antes
  // para uma migration renomeada não conviver com a antiga no pacote publicado.
  onSuccess:
    'rm -rf dist/migrations dist/migrations-v1 && mkdir -p dist/migrations dist/migrations-v1 && cp -r src/migrations/* dist/migrations/ && cp -r src/migrations-v1/* dist/migrations-v1/',
})

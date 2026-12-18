-- A busca ignorava maiusculas mas nao acentos: "chale" nao achava "Chalé", "pao" nao achava "pão".
-- Passa a comparar os dois lados sem acento.
--
-- `translate` e nativo e IMMUTABLE, entao nao ha extensao a instalar (a `unaccent` exige
-- permissao de superusuario em parte dos Postgres gerenciados e seu dicionario nao e IMMUTABLE
-- para indice sem um wrapper preso ao schema da extensao). Este wrapper e o que torna a
-- expressao indexavel.
CREATE OR REPLACE FUNCTION "catalog"."immutable_unaccent"(text) RETURNS text
  AS $$ SELECT translate($1,
    'ÁÀÂÃÄÅáàâãäåÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñÝýÿ',
    'AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNnYyy') $$
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT;--> statement-breakpoint
-- Indice de expressao so serve quando a query repete a expressao EXATA (ver conditions.ts); os
-- antigos, sobre a coluna crua, passam a ficar sem uso.
DROP INDEX IF EXISTS "catalog"."idx_products_name_trgm";--> statement-breakpoint
DROP INDEX IF EXISTS "catalog"."idx_products_brand_trgm";--> statement-breakpoint
DROP INDEX IF EXISTS "catalog"."idx_products_aliases_trgm";--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_products_name_trgm_unaccent" ON "catalog"."products"
  USING gin ("catalog"."immutable_unaccent"("name") gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_products_brand_trgm_unaccent" ON "catalog"."products"
  USING gin ("catalog"."immutable_unaccent"(coalesce("brand", '')) gin_trgm_ops);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_products_aliases_trgm_unaccent" ON "catalog"."products"
  USING gin ("catalog"."immutable_unaccent"("catalog"."immutable_array_to_string"("aliases")) gin_trgm_ops);

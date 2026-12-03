-- Código estável do último erro do estorno: é o que as rotas expõem; `last_error` (texto livre) fica só para log e operação.
-- Aditiva e anulável. Rollback: ALTER TABLE "payment"."charge_refunds" DROP COLUMN IF EXISTS "last_error_code";
ALTER TABLE "payment"."charge_refunds" ADD COLUMN IF NOT EXISTS "last_error_code" varchar(60);

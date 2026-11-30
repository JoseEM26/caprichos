-- REGALO: tamaño exigido del producto (null = cualquiera) y promo independiente (solo con la línea marcada).
-- Columnas nuevas con default: no tocan las ofertas existentes (ninguna exige tamaño ni es independiente).
ALTER TABLE "oferta" ADD COLUMN IF NOT EXISTS "alcance_tamano_valor_id" BIGINT;
ALTER TABLE "oferta" ADD COLUMN IF NOT EXISTS "independiente" BOOLEAN NOT NULL DEFAULT false;

-- REGALO: presentación del regalo. Null + libre=false = la más pequeña (como hasta ahora); valor = esa presentación; libre = el cliente elige.
ALTER TABLE "oferta" ADD COLUMN IF NOT EXISTS "regalo_tamano_valor_id" BIGINT;
ALTER TABLE "oferta" ADD COLUMN IF NOT EXISTS "regalo_tamano_libre" BOOLEAN NOT NULL DEFAULT false;

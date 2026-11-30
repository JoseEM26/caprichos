-- Promo REGALO («compra N y lleva un producto de regalo») y envío gratis incluido en COMBO o REGALO.
-- Columnas nuevas con default: no tocan filas existentes (ninguna oferta actual es REGALO ni incluye envío).
ALTER TABLE "oferta" ADD COLUMN IF NOT EXISTS "regalo_producto_ids" BIGINT[] NOT NULL DEFAULT ARRAY[]::BIGINT[];
ALTER TABLE "oferta" ADD COLUMN IF NOT EXISTS "regalo_cantidad" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "oferta" ADD COLUMN IF NOT EXISTS "incluye_envio_gratis" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "pedido_linea" ADD COLUMN IF NOT EXISTS "es_regalo" BOOLEAN NOT NULL DEFAULT false;

-- Sin el tipo REGALO en esta restricción, crear la oferta falla con Internal Server Error.
ALTER TABLE "oferta" DROP CONSTRAINT "ck_oferta_tipo";
ALTER TABLE "oferta"
  ADD CONSTRAINT "ck_oferta_tipo" CHECK ("tipo" IN ('COMBO', 'LLEVA_PAGA', 'DESCUENTO', 'ENVIO_GRATIS', 'REGALO'));

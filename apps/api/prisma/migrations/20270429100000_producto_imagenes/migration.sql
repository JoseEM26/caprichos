-- Imágenes extra por producto (galería de la carta). Tabla nueva y aditiva: sin filas = todo como antes.
CREATE TABLE IF NOT EXISTS "producto_imagen" (
  "id" BIGSERIAL PRIMARY KEY,
  "producto_id" BIGINT NOT NULL REFERENCES "producto"("id") ON DELETE CASCADE,
  "archivo_id" BIGINT NOT NULL REFERENCES "archivo"("id") ON DELETE RESTRICT,
  "orden" INTEGER NOT NULL DEFAULT 0,
  "creado_en" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "producto_imagen_producto_id_orden_idx" ON "producto_imagen"("producto_id","orden");

-- Alerta VERIFICAR COBRO de los deliveries cobrados por el repartidor (digital sin captura legible o tarjeta).
-- Tabla nueva y aditiva: sin fila = sin alerta; no hay backfill.
CREATE TABLE IF NOT EXISTS "cobro_verificacion" (
  "id" BIGSERIAL PRIMARY KEY,
  "pedido_id" BIGINT NOT NULL REFERENCES "pedido"("id") ON DELETE RESTRICT,
  "medio" TEXT NOT NULL,
  "monto" DECIMAL(12,2) NOT NULL,
  "motivo" TEXT NOT NULL,
  "sin_captura" BOOLEAN NOT NULL DEFAULT false,
  "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
  "repartidor_party_id" BIGINT,
  "creado_en" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "resuelto_por_party_id" BIGINT,
  "resuelto_en" TIMESTAMPTZ,
  "nota" TEXT,
  "medio_final" TEXT,
  CONSTRAINT "cobro_verificacion_estado_chk" CHECK ("estado" IN ('PENDIENTE','CONFIRMADO','CORREGIDO','RECHAZADO','REEMPLAZADA')),
  CONSTRAINT "cobro_verificacion_medio_chk" CHECK ("medio" IN ('YAPE','PLIN','TRANSFERENCIA','TARJETA'))
);
CREATE INDEX IF NOT EXISTS "cobro_verificacion_pedido_id_idx" ON "cobro_verificacion"("pedido_id");
CREATE INDEX IF NOT EXISTS "cobro_verificacion_estado_idx" ON "cobro_verificacion"("estado");
-- Una sola alerta pendiente por pedido y medio
CREATE UNIQUE INDEX IF NOT EXISTS "cobro_verificacion_pendiente_key" ON "cobro_verificacion"("pedido_id","medio") WHERE "estado" = 'PENDIENTE';

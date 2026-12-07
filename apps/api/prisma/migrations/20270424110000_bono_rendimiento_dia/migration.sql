-- Resultado definitivo del bono por día y lo ya pagado en planilla por persona y día.
CREATE TABLE IF NOT EXISTS "bono_rendimiento_dia" (
  "id" BIGSERIAL PRIMARY KEY,
  "fecha" DATE NOT NULL,
  "escala_id" BIGINT,
  "escala_nombre" VARCHAR(60),
  "nivel_nombre" VARCHAR(40),
  "venta" DECIMAL(12,2) NOT NULL,
  "bono_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "origen" VARCHAR(10) NOT NULL,
  "motivo" TEXT,
  "fijado_por" BIGINT,
  "fijado_en" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "bono_rendimiento_dia_fecha_key" ON "bono_rendimiento_dia"("fecha");

CREATE TABLE IF NOT EXISTS "planilla_bono_dia" (
  "id" BIGSERIAL PRIMARY KEY,
  "party_id" BIGINT NOT NULL,
  "fecha" DATE NOT NULL,
  "monto_pagado" DECIMAL(12,2) NOT NULL,
  "planilla_periodo_id" BIGINT NOT NULL,
  CONSTRAINT "planilla_bono_dia_planilla_periodo_id_fkey" FOREIGN KEY ("planilla_periodo_id") REFERENCES "planilla_periodo"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "planilla_bono_dia_party_id_fecha_planilla_periodo_id_key" ON "planilla_bono_dia"("party_id", "fecha", "planilla_periodo_id");
CREATE INDEX IF NOT EXISTS "planilla_bono_dia_party_id_fecha_idx" ON "planilla_bono_dia"("party_id", "fecha");

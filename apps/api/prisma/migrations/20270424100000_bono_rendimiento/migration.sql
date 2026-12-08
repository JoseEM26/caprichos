-- Bono por rendimiento diario: escalas (por día de la semana y fechas especiales) con 3 niveles editables.
CREATE TABLE IF NOT EXISTS "bono_escala" (
  "id" BIGSERIAL PRIMARY KEY,
  "nombre" VARCHAR(60) NOT NULL,
  "dias_semana" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "fechas" DATE[] NOT NULL DEFAULT ARRAY[]::DATE[],
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "creado_en" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "actualizado_en" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "actualizado_por" BIGINT
);
CREATE TABLE IF NOT EXISTS "bono_nivel" (
  "id" BIGSERIAL PRIMARY KEY,
  "escala_id" BIGINT NOT NULL REFERENCES "bono_escala"("id") ON DELETE CASCADE,
  "orden" INTEGER NOT NULL,
  "nombre" VARCHAR(40) NOT NULL,
  "venta_minima" DECIMAL(12,2) NOT NULL,
  "bono" DECIMAL(12,2) NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS "bono_nivel_escala_id_orden_key" ON "bono_nivel"("escala_id", "orden");

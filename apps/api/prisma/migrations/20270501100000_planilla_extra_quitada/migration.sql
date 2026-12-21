-- Modo planilla: horas extra que el admin quita de una jornada. Aditiva: tabla nueva, no toca planilla_extra_aprobada ni datos existentes.

-- CreateTable
CREATE TABLE IF NOT EXISTS "planilla_extra_quitada" (
    "id" BIGSERIAL NOT NULL,
    "party_id" BIGINT NOT NULL,
    "jornada" DATE NOT NULL,
    "quitado_por" BIGINT NOT NULL,
    "quitado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "planilla_extra_quitada_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "planilla_extra_quitada_party_id_jornada_key" ON "planilla_extra_quitada" ("party_id", "jornada");

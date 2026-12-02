-- Horas extra a partir de X horas del período (modo planilla). NULL = regla de siempre; sin backfill.
ALTER TABLE "sueldo_personal" ADD COLUMN IF NOT EXISTS "horas_extra_desde" DECIMAL(6,1);
ALTER TABLE "sueldo_vigencia" ADD COLUMN IF NOT EXISTS "horas_extra_desde" DECIMAL(6,1);

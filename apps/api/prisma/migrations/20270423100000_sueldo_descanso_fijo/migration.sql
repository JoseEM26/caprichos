-- Descanso pagado FIJO por período (modo planilla): N días × H horas, como el Excel. Sin backfill: vacío = se usan los días de la semana.
ALTER TABLE "sueldo_personal" ADD COLUMN IF NOT EXISTS "descanso_fijo_dias" INTEGER;
ALTER TABLE "sueldo_personal" ADD COLUMN IF NOT EXISTS "descanso_fijo_horas" DECIMAL(4,1);
ALTER TABLE "sueldo_vigencia" ADD COLUMN IF NOT EXISTS "descanso_fijo_dias" INTEGER;
ALTER TABLE "sueldo_vigencia" ADD COLUMN IF NOT EXISTS "descanso_fijo_horas" DECIMAL(4,1);

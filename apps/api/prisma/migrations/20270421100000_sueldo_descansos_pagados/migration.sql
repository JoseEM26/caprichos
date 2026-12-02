-- Descansos pagados (modo planilla): días de la semana (0 = domingo) que se pagan aunque no se trabajen. Sin backfill.
ALTER TABLE "sueldo_personal" ADD COLUMN IF NOT EXISTS "descansos_pagados" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];
ALTER TABLE "sueldo_vigencia" ADD COLUMN IF NOT EXISTS "descansos_pagados" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[];

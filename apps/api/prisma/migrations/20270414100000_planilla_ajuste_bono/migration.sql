-- «Registrar descuento o bono» (planilla de una persona) fallaba siempre al elegir Bono: la restricción de planilla_ajuste
-- solo aceptaba ADELANTO y DESCUENTO, aunque el código y el cálculo de la planilla ya manejan el tipo BONO.
ALTER TABLE "planilla_ajuste" DROP CONSTRAINT IF EXISTS "planilla_ajuste_tipo_check";
ALTER TABLE "planilla_ajuste" ADD CONSTRAINT "planilla_ajuste_tipo_check" CHECK ("tipo" IN ('ADELANTO', 'DESCUENTO', 'BONO'));

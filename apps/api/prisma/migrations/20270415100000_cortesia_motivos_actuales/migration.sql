-- Dar una cortesía con motivo PRUEBA, ERROR_COCINA, CUMPLEANOS o CLIENTE_FRECUENTE fallaba con «Internal server error»:
-- la restricción de cortesia.motivo solo aceptaba la lista anterior (los motivos actuales de la pantalla no estaban).
-- Se amplía a la lista actual MÁS la anterior (las cortesías viejas conservan su motivo). No toca datos.
-- Reversible: volver a la restricción de 20261230100000_cortesias (solo si no hay cortesías con los motivos nuevos).
ALTER TABLE "cortesia" DROP CONSTRAINT IF EXISTS "cortesia_motivo_check";
ALTER TABLE "cortesia" ADD CONSTRAINT "cortesia_motivo_check" CHECK ("motivo" IN (
    'CUMPLEANOS', 'CLIENTE_FRECUENTE', 'ERROR_COCINA', 'PRUEBA', 'OTRO',
    'COMPENSACION_ERROR_DEMORA', 'CUMPLEANOS_CLIENTE_FRECUENTE', 'DEGUSTACION_PROMOCION', 'RECLAMO_CLIENTE'
));

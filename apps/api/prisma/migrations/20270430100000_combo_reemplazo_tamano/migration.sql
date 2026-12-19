-- Alternativas de una parte por tamaño del combo. Aditiva: las filas existentes quedan con tamano_valor_id NULL
-- (= vale para todos los tamaños, como antes); no se borra ni reescribe ningún dato.

-- AlterTable
ALTER TABLE "combo_parte_reemplazo" ADD COLUMN IF NOT EXISTS "tamano_valor_id" BIGINT;

-- AddForeignKey
ALTER TABLE "combo_parte_reemplazo" ADD CONSTRAINT "combo_parte_reemplazo_tamano_valor_id_fkey" FOREIGN KEY ("tamano_valor_id") REFERENCES "lista_valor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Índice único anterior (parte + producto): impedía el mismo producto en dos tamaños. Se reemplaza por uno con tamaño.
DROP INDEX IF EXISTS "combo_parte_reemplazo_combo_parte_id_producto_id_key";

-- Unicidad con tamaño (NULL cuenta como distinto en Postgres: el caso NULL va en el índice parcial de abajo)
CREATE UNIQUE INDEX IF NOT EXISTS "combo_parte_reemplazo_combo_parte_id_producto_id_tamano_valor_id_key" ON "combo_parte_reemplazo"("combo_parte_id", "producto_id", "tamano_valor_id");

-- Sin tamaño (NULL): un producto como mucho una vez por parte, como antes
CREATE UNIQUE INDEX IF NOT EXISTS "combo_parte_reemplazo_sin_tamano_key" ON "combo_parte_reemplazo"("combo_parte_id", "producto_id") WHERE "tamano_valor_id" IS NULL;

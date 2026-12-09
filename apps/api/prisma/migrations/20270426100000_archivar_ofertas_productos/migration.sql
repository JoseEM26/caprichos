-- Archivar ofertas y productos (p. ej. combos viejos) para que no hagan ruido en el panel.
ALTER TABLE "oferta" ADD COLUMN "archivada" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "producto" ADD COLUMN "archivado" BOOLEAN NOT NULL DEFAULT false;

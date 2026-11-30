-- REGALO: el cliente puede elegir el producto de regalo de una categoría (además de productos sueltos).
-- Columna nueva con default vacío: no toca las ofertas existentes.
ALTER TABLE "oferta" ADD COLUMN "regalo_categoria_ids" BIGINT[] NOT NULL DEFAULT ARRAY[]::BIGINT[];

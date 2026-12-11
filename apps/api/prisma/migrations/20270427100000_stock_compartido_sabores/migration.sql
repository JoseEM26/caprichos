-- «Stock compartido entre sabores»: el producto con sabores lleva un solo saldo general (tabla stock) en vez de uno por sabor.
ALTER TABLE "producto" ADD COLUMN "stock_compartido_sabores" BOOLEAN NOT NULL DEFAULT false;

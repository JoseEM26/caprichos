import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * Guarda de la base: la restricción ck_oferta_tipo vigente (la última migración que la toca) debe aceptar los 5 tipos.
 * Si falta REGALO, crear esa oferta da Internal Server Error (la restricción la rechaza).
 */
describe('oferta.tipo: la restricción de la base acepta todos los tipos de oferta', () => {
  it('la última definición de ck_oferta_tipo incluye COMBO, LLEVA_PAGA, DESCUENTO, ENVIO_GRATIS y REGALO', () => {
    const carpeta = join(__dirname, '../../../prisma/migrations');
    const ultima = readdirSync(carpeta)
      .sort()
      .map((n) => { try { return readFileSync(join(carpeta, n, 'migration.sql'), 'utf8'); } catch { return ''; } })
      .filter((sql) => /CONSTRAINT "ck_oferta_tipo" CHECK/.test(sql))
      .pop();
    expect(ultima).toBeDefined();
    const bloque = ultima!.slice(ultima!.indexOf('"ck_oferta_tipo" CHECK'));
    const permitido = bloque.slice(0, bloque.indexOf(')') + 1);
    for (const tipo of ['COMBO', 'LLEVA_PAGA', 'DESCUENTO', 'ENVIO_GRATIS', 'REGALO']) {
      expect(permitido).toContain(`'${tipo}'`);
    }
  });
});

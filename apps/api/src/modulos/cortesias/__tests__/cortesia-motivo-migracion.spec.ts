import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { MOTIVOS_CORTESIA, MOTIVOS_CORTESIA_ANTERIORES } from '../cortesia.tipos';

/**
 * Guarda del caso «cortesía para llevar con motivo PRUEBA → Internal server error»: la base rechazaba el motivo
 * porque su restricción no incluía la lista actual. Todo motivo que la pantalla ofrece (y los anteriores, que las
 * cortesías viejas conservan) debe estar en la restricción vigente de cortesia.motivo.
 */
describe('cortesia.motivo: la restricción de la base acepta todos los motivos', () => {
  it('la última definición de cortesia_motivo_check incluye los motivos actuales y los anteriores', () => {
    const carpeta = join(__dirname, '../../../../prisma/migrations');
    const ultima = readdirSync(carpeta)
      .sort()
      .map((n) => { try { return readFileSync(join(carpeta, n, 'migration.sql'), 'utf8'); } catch { return ''; } })
      .filter((sql) => /CONSTRAINT "cortesia_motivo_check" CHECK/.test(sql))
      .pop();
    expect(ultima).toBeDefined();
    const bloque = ultima!.slice(ultima!.indexOf('"cortesia_motivo_check" CHECK'));
    const permitido = bloque.slice(0, bloque.indexOf('))') > -1 ? bloque.indexOf('))') : undefined);
    for (const m of [...MOTIVOS_CORTESIA, ...MOTIVOS_CORTESIA_ANTERIORES]) {
      expect(permitido).toContain(`'${m.codigo}'`);
    }
  });
});

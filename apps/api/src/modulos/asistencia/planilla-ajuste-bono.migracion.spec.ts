import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * Guarda del caso «Registrar bono no funciona»: la última migración que define la restricción de tipo de
 * planilla_ajuste debe aceptar BONO (el servicio crea ajustes de tipo BONO).
 */
describe('planilla_ajuste acepta el tipo BONO', () => {
  it('la restricción vigente incluye ADELANTO, DESCUENTO y BONO', () => {
    const carpeta = join(__dirname, '../../../prisma/migrations');
    const ultima = readdirSync(carpeta)
      .sort()
      .map((n) => ({ n, sql: (() => { try { return readFileSync(join(carpeta, n, 'migration.sql'), 'utf8'); } catch { return ''; } })() }))
      .filter((m) => /ADD CONSTRAINT "planilla_ajuste_tipo_check"|CONSTRAINT "planilla_ajuste_tipo_check" CHECK/.test(m.sql))
      .pop();
    expect(ultima).toBeDefined();
    expect(ultima!.sql).toMatch(/planilla_ajuste_tipo_check"[^;]*'BONO'/);
  });
});

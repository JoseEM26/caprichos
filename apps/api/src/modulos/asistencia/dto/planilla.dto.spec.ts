import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { SueldoDto } from './planilla.dto';

const errores = (descansosPagados: unknown) =>
  validateSync(plainToInstance(SueldoDto, { modalidad: 'MENSUAL', monto: 1000, descansosPagados })).filter((e) => e.property === 'descansosPagados').length;

describe('SueldoDto.descansosPagados', () => {
  it('acepta [], enteros 0 a 6 sin repetir y ausente', () => {
    expect(errores([])).toBe(0);
    expect(errores([0, 6, 3])).toBe(0);
    expect(errores(undefined)).toBe(0);
  });
  it('rechaza repetidos, fuera de 0–6, decimales, no arreglo y más de 7', () => {
    for (const malo of [[0, 0], [7], [-1], [1.5], 'lun', [0, 1, 2, 3, 4, 5, 6, 6]]) expect(errores(malo)).toBeGreaterThan(0);
  });
});

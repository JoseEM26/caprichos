import { describe, it, expect } from 'vitest';
import { ZOOM_FIJO, useVistaTarjetas } from '../useVistaTarjetas';

describe('Vista de tarjetas', () => {
  it('las tarjetas conservan su tamaño original (sin zoom ni controles)', () => {
    const v = useVistaTarjetas('pedidos');
    expect(ZOOM_FIJO).toBe(1);
    expect(v.zoom).toBe(1);
    expect(v.columnas).toBe('auto');
    expect(v.comoda).toBe(false);
    expect(v.clase).toBe('');
    expect(v.estilo).toEqual({});
  });
});

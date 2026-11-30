import { describe, it, expect } from 'vitest';
import { ZOOM_FIJO, useVistaTarjetas } from '../useVistaTarjetas';

describe('Vista de tarjetas', () => {
  it('siempre va al 70 %, con columnas automáticas y densidad compacta (sin controles)', () => {
    const v = useVistaTarjetas('pedidos');
    expect(ZOOM_FIJO).toBe(0.7);
    expect(v.zoom).toBe(0.7);
    expect(v.columnas).toBe('auto');
    expect(v.comoda).toBe(false);
    expect(v.clase).toBe('');
    expect(v.estilo).toEqual({ zoom: 0.7 });
  });
});

import { lineasDeArea, notaParaCocina, notaSinRegalo } from './comandas.service';

jest.mock('../salon/salon.service', () => ({ SalonService: class {} }));
jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));

const regalo = {
  id: 10n,
  nombre: 'Café',
  cantidad: 1,
  area_id: 2n,
  producto_id: 5n,
  es_regalo: true,
  linea_combo_id: null,
  tamano: 'Pequeño',
  nota: 'Regalo: Media docena · sin azúcar',
  nombres_persona: ['Luis'],
  opcionesElegidas: [{ opcion_nombre: 'Leche de avena', grupo_nombre: 'Leche' }],
  sabores: [],
  para_llevar: false,
  listas: 0,
  despachadas: 0,
};
const normal = { ...regalo, id: 11n, nombre: 'Dona', es_regalo: false, tamano: null, nota: null, nombres_persona: [], opcionesElegidas: [] };

describe('cocina: línea de regalo', () => {
  it('lineasDeArea marca esRegalo, conserva tamaño, opciones y vaso, y quita «Regalo: …» de la nota', () => {
    const [r, n] = lineasDeArea([regalo, normal], 2n);
    expect(r.esRegalo).toBe(true);
    expect(r.tamano).toBe('Pequeño');
    expect(r.opciones.map((o) => o.nombre)).toContain('Leche de avena');
    expect(r.personas).toEqual(['Luis']);
    expect(r.nota).toBe('sin azúcar');
    expect(n.esRegalo).toBe(false);
    expect(n.nota).toBeNull();
  });

  it('notaSinRegalo quita solo el trozo «Regalo: …»', () => {
    expect(notaSinRegalo('Regalo: Media docena')).toBeNull();
    expect(notaSinRegalo('Regalo: Media docena · sin hielo · poca azúcar')).toBe('sin hielo · poca azúcar');
    expect(notaSinRegalo('sin hielo')).toBe('sin hielo');
  });

  it('notaParaCocina no toca la nota de una línea normal', () => {
    expect(notaParaCocina({ nota: 'Regalo: X', es_regalo: false, linea_combo_id: null }, [])).toBe('Regalo: X');
  });
});

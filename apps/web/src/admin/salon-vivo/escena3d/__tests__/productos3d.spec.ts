import { describe, expect, it } from 'vitest';
import { echaVapor, MAX_BANDEJA, piezaDeTipo, planServicio, tiposDeLineas } from '../productos3d';
import { lineasListasParaLlevar } from '../entrega';
import { cantidadClientes } from '../acompanantes';
import type { LineaVivo, TipoProducto } from '../../salonVivoApi';

const l = (tipo: TipoProducto, cantidad = 1, extra: Partial<LineaVivo> = {}): LineaVivo =>
  ({ nombre: tipo, cantidad, tipo, area: null, tamano: null, opciones: [], para: [], listas: 0, despachadas: 0, ...extra });

describe('tipo -> pieza', () => {
  it('cada tipo tiene su pieza y solo lo caliente echa vapor', () => {
    expect(piezaDeTipo('FRAPPE')).toBe('vaso_alto');
    expect(piezaDeTipo('ICED')).toBe('vaso_hielo');
    expect(piezaDeTipo('FROZEN')).toBe('vaso_frozen');
    expect(piezaDeTipo('CALIENTE')).toBe('taza');
    expect(piezaDeTipo('WAFFLE')).toBe('waffle');
    expect(piezaDeTipo('PANQUEQUE')).toBe('panqueques');
    expect(piezaDeTipo('DONA')).toBe('dona');
    expect(piezaDeTipo('SALADO')).toBe('salado');
    expect(piezaDeTipo('POSTRE')).toBe('torta');
    expect(piezaDeTipo('COMBO')).toBe('combo');
    expect(piezaDeTipo('OTRO')).toBe('plato');
    expect(echaVapor('CALIENTE')).toBe(true);
    expect(echaVapor('FRAPPE')).toBe(false);
  });
});

describe('plan de servicio', () => {
  it('4 frappés para 4 personas: una bebida cada uno, sin plato', () => {
    const p = planServicio([l('FRAPPE', 4)], 4);
    expect(p.map((r) => r.bebida)).toEqual(['FRAPPE', 'FRAPPE', 'FRAPPE', 'FRAPPE']);
    expect(p.every((r) => r.plato === null)).toBe(true);
  });
  it('4 bebidas + 2 panqueques para 4: cada uno su bebida; la comida llega a dos', () => {
    const p = planServicio([l('ICED', 4), l('PANQUEQUE', 2)], 4);
    expect(p.every((r) => r.bebida === 'ICED')).toBe(true);
    expect(p.filter((r) => r.plato === 'PANQUEQUE')).toHaveLength(2);
  });
  it('con «Para»: cada línea va a su dueño, y un cliente tiene bebida y plato', () => {
    const p = planServicio([l('WAFFLE', 1, { para: ['Luis'] }), l('FRAPPE', 1, { para: ['Ana'] }), l('CALIENTE', 1, { para: ['Luis'] })], 2);
    // Ana es la primera en aparecer? Waffle de Luis aparece primero: Luis = 0, Ana = 1
    expect(p[0]).toEqual({ bebida: 'CALIENTE', plato: 'WAFFLE' });
    expect(p[1]).toEqual({ bebida: 'FRAPPE', plato: null });
  });
  it('sin «Para» se reparte en orden; sin líneas nadie recibe nada; las sobrantes no se dibujan', () => {
    expect(planServicio([l('DONA', 2)], 3).map((r) => r.plato)).toEqual(['DONA', 'DONA', null]);
    expect(planServicio([], 2)).toEqual([{ bebida: null, plato: null }, { bebida: null, plato: null }]);
    expect(planServicio([l('FRAPPE', 5)], 2).map((r) => r.bebida)).toEqual(['FRAPPE', 'FRAPPE']);
  });
  it('la bandeja lleva las piezas del pedido, con tope', () => {
    expect(tiposDeLineas([l('PANQUEQUE', 2), l('FRAPPE', 1)])).toEqual(['PANQUEQUE', 'PANQUEQUE', 'FRAPPE']);
    expect(tiposDeLineas([l('FRAPPE', 20)])).toHaveLength(MAX_BANDEJA);
  });
});

describe('entrega parcial', () => {
  it('lleva solo listas menos despachadas', () => {
    const r = lineasListasParaLlevar([l('FRAPPE', 3, { listas: 3, despachadas: 1 }), l('WAFFLE', 2, { listas: 0 }), l('DONA', 1, { listas: 1, despachadas: 1 })]);
    expect(r.map((x) => [x.tipo, x.cantidad])).toEqual([['FRAPPE', 2]]);
    expect(lineasListasParaLlevar(undefined)).toEqual([]);
  });
});

describe('cantidadClientes según la API', () => {
  it('personas, luego bebidas, luego 2; acotado a sillas y cupo', () => {
    expect(cantidadClientes({ personas: 3, bebidas: 4, sillas: 4 })).toBe(3);
    expect(cantidadClientes({ personas: null, bebidas: 4, sillas: 4 })).toBe(4);
    expect(cantidadClientes({ bebidas: 0, sillas: 4 })).toBe(2);
    expect(cantidadClientes({ bebidas: 9, sillas: 4, cupo: 3 })).toBe(3);
  });
});

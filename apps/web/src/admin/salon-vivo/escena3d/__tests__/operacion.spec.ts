import { describe, expect, it } from 'vitest';
import { chipReparto, diffPersonal, elegirSlotEntrega, elegirTarea, gruposEspera, nombreRepartidor, repartirMotos } from '../operacion';
import { fraseEntrega, fraseEspera, primerNombre, productoPrincipal } from '../frases';
import { nivelConsumo } from '../productos3d';
import type { LineaVivo } from '../../salonVivoApi';

const lin = (nombre: string, cantidad = 1, extra: Partial<LineaVivo> = {}): LineaVivo => ({ nombre, cantidad, tipo: 'OTRO', area: null, tamano: null, opciones: [], para: [], listas: 0, despachadas: 0, ...extra });

describe('cola de los meseros', () => {
  it('despacho antes que cuentas, tomar pedido y limpiar', () => {
    const c = [{ tipo: 'limpiar', espera: 9 }, { tipo: 'tomar', espera: 9 }, { tipo: 'cuenta', espera: 1 }, { tipo: 'pedido', espera: 0 }] as const;
    expect(elegirTarea([...c])).toBe(3);
    expect(elegirTarea([c[0], c[1], c[2]])).toBe(2);
    expect(elegirTarea([c[0], c[1]])).toBe(1);
  });
  it('dentro del mismo tipo, el que más espera; en empate, el más antiguo', () => {
    expect(elegirTarea([{ tipo: 'pedido', espera: 3 }, { tipo: 'llevar', espera: 12 }, { tipo: 'delivery', espera: 12 }])).toBe(1);
    expect(elegirTarea([{ tipo: 'tomar', espera: 2 }, { tipo: 'tomar', espera: 2 }])).toBe(0);
    expect(elegirTarea([])).toBe(-1);
  });
});

describe('motos y repartidores', () => {
  const libre = { codigo: null, ocupado: false };
  it('una moto por pedido en reparto, sin repetir y con tope', () => {
    const r = repartirMotos([libre, libre, libre], ['A', 'B', 'C', 'D'], new Set(['A', 'B', 'C', 'D']));
    expect(r.asignar).toEqual([[0, 'A'], [1, 'B'], [2, 'C']]);
    expect(r.liberar).toEqual([]);
  });
  it('un pedido que ya tiene moto no se reasigna y el nuevo toma el casillero libre', () => {
    const r = repartirMotos([{ codigo: 'A', ocupado: false }, libre], ['A', 'B'], new Set(['A', 'B']));
    expect(r.asignar).toEqual([[1, 'B']]);
  });
  it('la moto vuelve cuando su pedido deja de estar en reparto, salvo que esté ocupada o aún sea vigente', () => {
    expect(repartirMotos([{ codigo: 'A', ocupado: false }], [], new Set()).liberar).toEqual([0]);
    expect(repartirMotos([{ codigo: 'A', ocupado: true }], [], new Set()).liberar).toEqual([]);
    expect(repartirMotos([{ codigo: 'A', ocupado: false }], [], new Set(['A'])).liberar).toEqual([]);
  });
  it('un casillero recién liberado no se reasigna en el mismo refresco', () => {
    const r = repartirMotos([{ codigo: 'A', ocupado: false }], ['B'], new Set(['B']));
    expect(r.liberar).toEqual([0]); expect(r.asignar).toEqual([]);
  });
  it('en modo ligero (un solo casillero) solo sale una moto', () => {
    expect(repartirMotos([libre], ['A', 'B'], new Set(['A', 'B'])).asignar).toEqual([[0, 'A']]);
  });
  it('Capri entrega al primer repartidor libre, o crea uno, o llama a uno de vuelta', () => {
    const p = { estado: 'parqueada', ocupado: false, codigo: null } as const;
    const fuera = { estado: 'ruta', ocupado: false, codigo: 'A' } as const;
    expect(elegirSlotEntrega([fuera, p], 3)).toEqual({ k: 1 });
    expect(elegirSlotEntrega([fuera], 3)).toBe('nuevo');
    expect(elegirSlotEntrega([fuera], 1)).toEqual({ k: 0 });
    expect(elegirSlotEntrega([{ ...fuera, ocupado: true }], 1)).toEqual({ k: 0 });
  });
  it('nombre del repartidor: el del pedido, el del personal o genérico', () => {
    expect(nombreRepartidor({ repartidor: 'Luis Pérez' }, [], 0)).toBe('Luis');
    expect(nombreRepartidor({ repartidor: null }, [{ nombre: 'Ana', rol: 'MOZO' }, { nombre: 'Rocío', rol: 'REPARTIDOR' }], 0)).toBe('Rocío');
    expect(nombreRepartidor(undefined, undefined, 1)).toBe('Repartidor');
  });
  it('chip: minutos en ruta / ETA y cambia a tarde cuando pasa la ETA', () => {
    expect(chipReparto({ nombre: 'Luis', codigo: 'CP-9', minutosEnRuta: 12, etaMin: 20 })).toEqual({ texto: 'Luis · CP-9 · 12 / 20 min', estado: 'ok' });
    expect(chipReparto({ nombre: 'Luis', codigo: 'CP-9', minutosEnRuta: 25, etaMin: 20 }).estado).toBe('tarde');
    expect(chipReparto({ nombre: 'Luis', codigo: 'CP-9', minutosEnRuta: 5 }).texto).toBe('Luis · CP-9 · 5 min');
    expect(chipReparto({ nombre: 'Luis', codigo: 'CP-9' })).toEqual({ texto: 'Luis · CP-9', estado: 'ok' });
  });
});

describe('lista de espera', () => {
  it('sin espera no hay grupos', () => { expect(gruposEspera(undefined)).toEqual([]); expect(gruposEspera([])).toEqual([]); });
  it('etiqueta «Esperan mesa · 15 min · Lucía ×3» y una persona por cliente', () => {
    const g = gruposEspera([{ personas: 3, minutos: 15, nombre: 'Lucía Ramos' }]);
    expect(g).toHaveLength(1);
    expect(g[0].texto).toBe('Esperan mesa · 15 min · Lucía ×3');
    expect(g[0].mostrar).toBe(3);
  });
  it('máximo 6 personas en total y 4 grupos', () => {
    const g = gruposEspera([{ personas: 4, minutos: 1, nombre: 'A' }, { personas: 4, minutos: 2, nombre: 'B' }, { personas: 2, minutos: 3, nombre: 'C' }]);
    expect(g.map((x) => x.mostrar)).toEqual([4, 2]);
    expect(g[1].texto).toContain('×4');
    const muchos = gruposEspera(Array.from({ length: 6 }, (_, i) => ({ personas: 1, minutos: i, nombre: 'N' + i })));
    expect(muchos).toHaveLength(4);
  });
  it('sin nombre solo muestra minutos y cantidad; grupos iguales tienen claves distintas', () => {
    const g = gruposEspera([{ personas: 2, minutos: 4, nombre: null }, { personas: 2, minutos: 5, nombre: null }]);
    expect(g[0].texto).toBe('Esperan mesa · 4 min · ×2');
    expect(g[0].clave).not.toBe(g[1].clave);
  });
  it('modo ligero: menos personas y grupos', () => {
    const g = gruposEspera([{ personas: 2, minutos: 1, nombre: 'A' }, { personas: 2, minutos: 1, nombre: 'B' }, { personas: 1, minutos: 1, nombre: 'C' }], { personas: 3, grupos: 2 });
    expect(g.map((x) => x.mostrar)).toEqual([2, 1]);
  });
});

describe('meseros según el personal', () => {
  const personal = [{ nombre: 'Luis Díaz', rol: 'MOZO' }, { nombre: 'Ana', rol: 'COCINERO' }, { nombre: 'Luis', rol: 'MOZO' }, { nombre: 'Capri', rol: 'MOZO' }, { nombre: 'Eva', rol: 'MOZO' }, { nombre: 'Rosa', rol: 'MOZO' }, { nombre: 'Zoe', rol: 'MOZO' }];
  it('uno por mozo, sin repetidos ni Capri, con tope', () => {
    expect(diffPersonal([], personal, 3).agregar).toEqual(['Luis', 'Eva', 'Rosa']);
    expect(diffPersonal([], personal, 1).agregar).toEqual(['Luis']);
  });
  it('agrega los nuevos y quita los que ya no están en turno', () => {
    expect(diffPersonal(['Luis', 'Pedro'], personal, 3)).toEqual({ agregar: ['Eva', 'Rosa'], quitar: ['Pedro'] });
    expect(diffPersonal(['Luis'], undefined, 3)).toEqual({ agregar: [], quitar: ['Luis'] });
  });
});

describe('frases reales', () => {
  it('nombre de pila y nada que parezca teléfono', () => {
    expect(primerNombre('  Lucía Mejía ')).toBe('Lucía');
    expect(primerNombre('987654321')).toBeNull();
    expect(primerNombre(null)).toBeNull();
  });
  it('producto principal: el de más unidades, en empate el primero', () => {
    expect(productoPrincipal([lin('Waffle', 1), lin('Frappé Oreo', 2)])?.nombre).toBe('Frappé Oreo');
    expect(productoPrincipal([lin('Waffle', 1), lin('Dona', 1)])?.nombre).toBe('Waffle');
    expect(productoPrincipal([])).toBeNull();
  });
  it('entrega nombra el producto y al cliente, sin inventar', () => {
    expect(fraseEntrega('Lucía', [lin('Frappé Oreo')])).toBe('¡Aquí tienes tu Frappé Oreo, Lucía!');
    expect(fraseEntrega(null, [lin('Frappé Oreo')])).toBe('¡Aquí tienes tu Frappé Oreo!');
    expect(fraseEntrega('Lucía', undefined)).toBe('¡Aquí tienes, Lucía! Gracias 💛');
  });
  it('mesa que espera: lo que pidieron', () => {
    expect(fraseEspera([lin('Waffle')])).toBe('Su waffle ya casi sale');
    expect(fraseEspera([lin('Waffle'), lin('Café', 2)])).toBe('Su café y 2 más ya casi salen');
    expect(fraseEspera([])).toBeNull();
  });
});

describe('consumo de lo servido', () => {
  it('recién servido = 1, baja con los minutos y nunca queda vacío del todo', () => {
    expect(nivelConsumo(0)).toBe(1);
    expect(nivelConsumo(10)).toBeCloseTo(0.5);
    expect(nivelConsumo(500)).toBeCloseTo(0.12);
    expect(nivelConsumo(-3)).toBe(1);
    expect(nivelConsumo(NaN)).toBe(1);
  });
  it('es decreciente', () => { for (let m = 0; m < 25; m++) expect(nivelConsumo(m + 1)).toBeLessThanOrEqual(nivelConsumo(m)); });
});

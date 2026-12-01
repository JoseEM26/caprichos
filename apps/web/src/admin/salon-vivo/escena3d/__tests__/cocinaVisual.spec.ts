import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { colorTicket, crearCocinaVisual, piezasPase, textoRitmo, ticketsDeArea } from '../cocinaVisual';
import { crearCtx } from '../base';

const lin = (nombre: string, area: string, tipo: any = 'FRAPPE', extra = {}) => ({ nombre, cantidad: 2, tipo, area, tamano: null, opciones: [], para: [], listas: 0, despachadas: 0, ...extra });
const ped = (codigo: string, minutos: number, areas: any[], lineas: any[]) => ({ id: codigo, codigo, modalidad: 'MESA', estado: 'PREPARANDO', cliente: null, mesas: [], mesaIds: [], minutos, productos: 1, items: [], lineas, areas });
const d: any = {
  cocina: [
    ped('A1', 5, [{ nombre: 'Bebidas', estado: 'PENDIENTE' }, { nombre: 'Salados', estado: 'LISTA' }], [lin('Frappe', 'Bebidas'), lin('Sandwich', 'Salados', 'SALADO')]),
    ped('A2', 16, [{ nombre: 'Bebidas', estado: 'PENDIENTE' }], [lin('Iced', 'Bebidas', 'ICED')]),
  ],
  despacho: [ped('B1', 3, [{ nombre: 'Postres', estado: 'LISTA' }], [lin('Torta', 'Postres', 'POSTRE')])],
  conteos: { minutosCocinaPromedio: 9.4 }, personal: [{ nombre: 'Rosa Pérez', rol: 'COCINERO', area: 'Bebidas' }],
};

describe('cocina visual: funciones puras', () => {
  it('color por minutos', () => {
    expect(colorTicket(0)).toBe('verde'); expect(colorTicket(7.9)).toBe('verde');
    expect(colorTicket(8)).toBe('ambar'); expect(colorTicket(14)).toBe('ambar');
    expect(colorTicket(15)).toBe('rojo');
  });
  it('tickets del área: pendientes, el más demorado primero, solo sus líneas', () => {
    const t = ticketsDeArea(d, 'BEBID');
    expect(t.map((x) => x.codigo)).toEqual(['A2', 'A1']);
    expect(t[1].lineas.map((l) => l.nombre)).toEqual(['Frappe']);
    expect(ticketsDeArea(d, 'SALAD')).toEqual([]); // Salados ya LISTA en A1
    expect(ticketsDeArea({ cocina: [] }, 'BEBID')).toEqual([]);
  });
  it('pase: área lista o pedido en despacho, tope 6', () => {
    expect(piezasPase(d).map((p) => p.tipo)).toEqual(['SALADO', 'POSTRE']);
    const muchos: any = { cocina: [], despacho: Array.from({ length: 9 }, (_, i) => ped('P' + i, 1, [], [lin('x', 'Bebidas')])) };
    expect(piezasPase(muchos)).toHaveLength(6);
  });
  it('ritmo', () => {
    expect(textoRitmo(0, 9)).toBe('libre');
    expect(textoRitmo(3, 9.4)).toBe('3 en preparación · promedio 9 min');
  });
});

describe('cocina visual con ctx simulado', () => {
  it('crea, aplica y libera sin dejar etiquetas', () => {
    const capa = document.createElement('div');
    const ctx = crearCtx(new THREE.Scene(), capa, 20, 20, false, false);
    const etq = ctx.etiqueta('sv-etq-area', new THREE.Vector3(0, 1.6, 0), 0);
    const cocinero: any = { raiz: new THREE.Group() };
    const z: any = { etq, clave: 'BEBID', area: 'BEBIDAS', carga: 2, cocineros: [cocinero], cx: 0, norte: -2, w: 7 };
    const local: any = { zonas: new Map([['BEBID', z]]), despachoCentro: new THREE.Vector3(3, 0.95, 0) };
    const base = ctx.etiquetas.length;
    const cv = crearCocinaVisual(ctx, local, {} as any);
    cv.aplicar(d); cv.paso(1, 0.016);
    expect(capa.textContent).toContain('Rosa');
    expect(capa.textContent).toContain('2 en preparación · promedio 9 min');
    cv.aplicar({ ...d, cocina: [], despacho: [] }); cv.paso(2, 0.016);
    cv.destruir();
    expect(ctx.etiquetas.length).toBe(base);
  });
});

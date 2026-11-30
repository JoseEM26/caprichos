import { describe, it, expect } from 'vitest';
import { resumenRegalo, textoElegirRegalo, textoRegalo } from '../regaloTextos';
import type { OfertaItem } from '../ofertasApi';

const bebidas = [{ id: '5', nombre: 'Bebidas' }];
const base = { id: 'r1', tipo: 'REGALO', nombre: 'x', activo: true, creadoEn: '', lleva: 6, productoNombre: 'Donas', alcanceProductoId: '10' } as const;

describe('regaloTextos con categorías de regalo', () => {
  it('solo categoría: dice «una de» con su nombre', () => {
    const o = { ...base, regaloCategoriaIds: ['5'], regaloProductoIds: [], regaloProductos: [{ id: '20', nombre: 'Frappé' }, { id: '21', nombre: 'Cappuccino' }] } as unknown as OfertaItem;
    expect(textoRegalo(o, bebidas)).toBe('una de Bebidas');
  });

  it('productos sueltos y categoría: «Frappé, Cappuccino o una de Bebidas» (sin repetir los de la categoría)', () => {
    const o = {
      ...base, regaloProductoIds: ['20', '21'], regaloCategoriaIds: ['5'],
      regaloProductos: [{ id: '20', nombre: 'Frappé' }, { id: '21', nombre: 'Cappuccino' }, { id: '22', nombre: 'Latte' }],
    } as unknown as OfertaItem;
    expect(textoRegalo(o, bebidas)).toBe('Frappé, Cappuccino o una de Bebidas');
  });

  it('sin nombre de categoría conocido dice «una categoría»', () => {
    const o = { ...base, regaloCategoriaIds: ['99'], regaloProductoIds: [], regaloProductos: [] } as unknown as OfertaItem;
    expect(textoRegalo(o, bebidas)).toBe('una categoría');
    expect(textoElegirRegalo(o, bebidas)).toBe('Elige tu regalo');
  });

  it('elegir regalo nombra la categoría cuando se conoce', () => {
    const o = { ...base, regaloCategoriaIds: ['5'], regaloProductos: [] } as unknown as OfertaItem;
    expect(textoElegirRegalo(o, bebidas)).toBe('Elige tu regalo de la categoría Bebidas');
  });

  it('el resumen de la lista usa las categorías', () => {
    const o = { ...base, regaloCategoriaIds: ['5'], regaloProductoIds: [], regaloProductos: [{ id: '20', nombre: 'Frappé' }], regaloCantidad: 1, incluyeEnvioGratis: true } as unknown as OfertaItem;
    expect(resumenRegalo(o, bebidas)).toBe('Compra 6 × Donas → regalo: una de Bebidas · + delivery gratis');
  });
});

describe('regaloTextos con presentación e independiente', () => {
  it('compra con tamaño: «Compra 1 × Media docena de Donas» y el resumen dice promo independiente', () => {
    const o = {
      ...base, lleva: 1, alcanceTamanoNombre: 'Media docena', incluyeEnvioGratis: true, independiente: true,
      regaloProductoIds: ['20'], regaloCategoriaIds: [], regaloProductos: [{ id: '20', nombre: 'Frappé' }],
    } as unknown as OfertaItem;
    expect(resumenRegalo(o, bebidas)).toBe('Compra 1 × Media docena de Donas → regalo: Frappé · + delivery gratis · promo independiente');
  });

  it('sin tamaño ni independiente no agrega nada al resumen', () => {
    const o = { ...base, regaloProductoIds: ['20'], regaloCategoriaIds: [], regaloProductos: [{ id: '20', nombre: 'Frappé' }] } as unknown as OfertaItem;
    expect(resumenRegalo(o, bebidas)).toBe('Compra 6 × Donas → regalo: Frappé');
  });
});

import { describe, expect, it } from 'vitest';
import type { Pedido } from '../pedidosApi';
import { enFiltroCaja, esCerrado, esEfectivoPorRecibir, estadoVisual } from '../estadosCaja';
import { accionDePedido } from '../accionesCaja';

const ped = (extra: Partial<Pedido> = {}) =>
  ({ id: '1', codigo: 'CP-1', estado: 'ENTREGADO', modalidad: 'DELIVERY', pago_estado: 'PENDIENTE', pago_metodo: 'EFECTIVO', efectivoDelivery: true, liquidado_en: null, ...extra }) as unknown as Pedido;

describe('delivery en efectivo entregado: sigue en Pedidos hasta liquidar al repartidor', () => {
  it('sin liquidar: sigue activo (no cerrado), con etiqueta propia y sin botón de acción', () => {
    const p = ped();
    expect(esEfectivoPorRecibir(p)).toBe(true);
    expect(esCerrado(p)).toBe(false);
    expect(estadoVisual(p).l).toBe('Entregado · falta recibir el efectivo');
    expect(accionDePedido(p, () => true)).toBeNull();
  });

  it('liquidado: pasa a cerrado y se llama «Finalizado»', () => {
    const p = ped({ liquidado_en: '2026-12-10T20:00:00Z' });
    expect(esEfectivoPorRecibir(p)).toBe(false);
    expect(esCerrado(p)).toBe(true);
    expect(estadoVisual(p).l).toBe('Finalizado');
  });

  it('delivery con tarjeta/Yape (sin efectivo del repartidor) entregado sigue cerrado y «Entregado»', () => {
    const p = ped({ pago_metodo: 'YAPE', efectivoDelivery: false });
    expect(esCerrado(p)).toBe(true);
    expect(estadoVisual(p).l).toBe('Entregado');
  });

  it('anulado o rechazado no cuenta aunque traiga la marca', () => {
    for (const estado of ['ANULADO', 'RECHAZADO']) {
      const p = ped({ estado });
      expect(esEfectivoPorRecibir(p)).toBe(false);
      expect(esCerrado(p)).toBe(true);
    }
  });

  it('entregado que no es delivery y ya pagado: cerrado', () => {
    expect(esCerrado(ped({ modalidad: 'LLEVAR', pago_estado: 'PAGADO' }))).toBe(true);
  });

  it('entregado de mesa sin cobrar: sigue activo, «por cobrar», con botón Cobrar', () => {
    const p = ped({ modalidad: 'MESA', pago_estado: 'PENDIENTE', efectivoDelivery: false });
    expect(esCerrado(p)).toBe(false);
    expect(estadoVisual(p).l).toBe('Entregado · por cobrar');
    expect(accionDePedido(p, () => true)?.tipo).toBe('cobrar');
  });

  it('el filtro «A domicilio» y «Todo» lo incluyen como activo', () => {
    const p = ped();
    expect(enFiltroCaja(p, 'domi')).toBe(true);
    expect(enFiltroCaja(p, 'todo')).toBe(true);
    expect(enFiltroCaja(p, 'listos')).toBe(false);
  });
});

describe('contadores del resumen', () => {
  it('el pendiente cuenta como activo, no como entregado; liquidado sí es entregado', async () => {
    const { filasDePedidos, resumirDia, enContador } = await import('../resumenDia');
    const r = resumirDia(filasDePedidos([ped(), ped({ id: '2', liquidado_en: '2026-12-10T20:00:00Z' }), ped({ id: '3', efectivoDelivery: false })]));
    expect(r.activos).toBe(1);
    expect(r.entregados).toBe(2);
    expect(enContador(ped(), 'entregados')).toBe(false);
    expect(enContador(ped({ liquidado_en: 'x' }), 'entregados')).toBe(true);
  });
});

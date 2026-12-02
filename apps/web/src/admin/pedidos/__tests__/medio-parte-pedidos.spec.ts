import { describe, it, expect } from 'vitest';
import type { Pedido } from '../pedidosApi';
import { montosPorMedio, parteEnMedios } from '../mediosFila';
import { totalesDeFilas } from '../TablaCaja';
import { COLUMNAS_CAJA } from '../columnasCaja';

const ped = (n: number, extra: Partial<Pedido> = {}) =>
  ({ id: String(n), codigo: `CP-${n}`, estado: 'ENTREGADO', pago_estado: 'PAGADO', total: 14.5, ...extra }) as unknown as Pedido;
const total = COLUMNAS_CAJA.find((c) => c.id === 'total')!;

// Dividido real (cobro Yape 7.50 + Efectivo 7.00); el plan viejo dice Efectivo 14.50 y no debe mandar
const dividido = ped(1, { mediosPago: ['YAPE', 'EFECTIVO'], montosMedios: { YAPE: 7.5, EFECTIVO: 7 }, planPago: [{ medio: 'EFECTIVO', monto: 14.5 }] });
// Ya cambiado a Efectivo 14.50 con cobro reasignado
const cambiado = ped(2, { mediosPago: ['EFECTIVO'], montosMedios: { EFECTIVO: 14.5 } });
// Sin cobro, con plan dividido
const conPlan = ped(3, { pago_estado: 'PENDIENTE', mediosPago: ['YAPE', 'EFECTIVO'], montosMedios: {}, planPago: [{ medio: 'YAPE', monto: 5 }, { medio: 'EFECTIVO', monto: 9.5 }] });
// Dos renglones del mismo medio
const dosRenglones = ped(4, { total: 10, mediosPago: ['EFECTIVO'], montosMedios: { EFECTIVO: 10 } });
// Varios medios, sin cobro ni plan: no se inventa un reparto
const sinDatos = ped(5, { pago_estado: 'PENDIENTE', mediosPago: ['YAPE', 'EFECTIVO'] });

describe('Pedidos: montos por medio', () => {
  it('manda el cobro; sin cobro, el plan; con varios medios y nada más, no inventa', () => {
    expect(montosPorMedio(dividido)).toEqual({ YAPE: 7.5, EFECTIVO: 7 });
    expect(montosPorMedio(cambiado)).toEqual({ EFECTIVO: 14.5 });
    expect(montosPorMedio(conPlan)).toEqual({ YAPE: 5, EFECTIVO: 9.5 });
    expect(montosPorMedio(sinDatos)).toEqual({});
    expect(montosPorMedio(ped(6, { mediosPago: ['PLIN'], total: 9 }))).toEqual({ PLIN: 9 });
  });

  it('parte bajo el filtro: Efectivo 7.00, Yape 7.50, sin filtro null; sin datos, null', () => {
    expect(parteEnMedios(dividido, ['EFECTIVO'])).toBe(7);
    expect(parteEnMedios(dividido, ['YAPE'])).toBe(7.5);
    expect(parteEnMedios(dividido, ['YAPE', 'EFECTIVO'])).toBe(14.5);
    expect(parteEnMedios(dividido, [])).toBeNull();
    expect(parteEnMedios(sinDatos, ['EFECTIVO'])).toBeNull();
  });

  it('columna Total: con filtro la parte y «de» el total completo; sin filtro, el total', () => {
    expect(total.texto(dividido, ['EFECTIVO'])).toBe('S/ 7.00 (de S/ 14.50)');
    expect(total.texto(dividido, ['YAPE'])).toBe('S/ 7.50 (de S/ 14.50)');
    expect(total.texto(dividido, [])).toBe('S/ 14.50');
    expect(total.texto(dividido)).toBe('S/ 14.50');
    expect(total.texto(cambiado, ['EFECTIVO'])).toBe('S/ 14.50');
  });

  it('pie sin filtro: total completo y montos del cobro', () => {
    const t = totalesDeFilas([dividido, cambiado, conPlan, dosRenglones]);
    expect(t.total).toBe(53.5);
    expect(t.porMedio).toEqual({ YAPE: 12.5, EFECTIVO: 41 });
  });

  it('pie con filtro Efectivo: suma lo que muestran las filas', () => {
    const filas = [dividido, cambiado, conPlan, dosRenglones];
    const t = totalesDeFilas(filas, ['EFECTIVO']);
    const visto = filas.reduce((a, p) => a + Number(total.texto(p, ['EFECTIVO']).match(/S\/ ([\d.]+)/)![1]), 0);
    expect(t.total).toBe(7 + 14.5 + 9.5 + 10);
    expect(t.total).toBe(visto);
    expect(t.porMedio).toEqual({ EFECTIVO: 41 });
  });

  it('pie con filtro Yape: solo la parte Yape', () => {
    const t = totalesDeFilas([dividido, conPlan], ['YAPE']);
    expect(t.total).toBe(12.5);
    expect(t.porMedio).toEqual({ YAPE: 12.5 });
  });
});

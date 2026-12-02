import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { VentasTurno } from '../VentasTurno';
import type { VentaDetalle } from '../cierreApi';
import type { CobroTurno } from '../../pedidos/pedidosApi';
import { preferenciasApi } from '../../../comun/usePreferencia';
import { unir, conParteFiltrada, filtrarVentas, totalesVentas, ventasACsv } from '../ventasTurno';

// Datos inventados: CP-1 dividido Yape 7.50 + Efectivo 7.00; CP-2 ya cambiado a Efectivo 14.50; CP-3 con dos renglones de Efectivo
const cobrados: CobroTurno[] = [
  { pedidoId: '1', codigo: 'CP-1', cliente: 'Ana Prueba', total: 14.5, medios: ['YAPE', 'EFECTIVO'], en: '2026-12-01T15:00:00Z' },
  { pedidoId: '2', codigo: 'CP-2', cliente: 'Beto Prueba', total: 14.5, medios: ['EFECTIVO'], en: '2026-12-01T16:00:00Z' },
  { pedidoId: '3', codigo: 'CP-3', cliente: 'Cira Prueba', total: 10, medios: ['EFECTIVO'], en: '2026-12-01T17:00:00Z' },
  { pedidoId: '4', codigo: 'CP-4', cliente: 'Dani Prueba', total: 20, medios: ['YAPE'], en: '2026-12-01T18:00:00Z' },
];
const det = (pedidoId: string, pagos: Array<{ medio: string; monto: number }>): VentaDetalle => ({
  pedidoId, modalidad: 'LLEVAR', canal: 'CAJA', estadoPedido: 'ENTREGADO', mesa: null, creadoEn: '2026-12-01T14:50:00Z',
  registradoPor: 'Lucia Cajera', cobradoPor: 'Lucia Cajera', cobradoPorMozo: null, repartidor: null, categorias: [],
  pagos, propina: 0, creditoPersonal: false, comprobante: null,
});
const ventas: VentaDetalle[] = [
  det('1', [{ medio: 'YAPE', monto: 7.5 }, { medio: 'EFECTIVO', monto: 7 }]),
  det('2', [{ medio: 'EFECTIVO', monto: 14.5 }]),
  det('3', [{ medio: 'EFECTIVO', monto: 4 }, { medio: 'EFECTIVO', monto: 6 }]),
  det('4', [{ medio: 'YAPE', monto: 20 }]),
];

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(preferenciasApi, 'obtener').mockRejectedValue(new Error('sin servidor'));
  vi.spyOn(preferenciasApi, 'guardar').mockResolvedValue({ clave: 'x', valor: null });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const filas = unir(cobrados, ventas);
const vista = (medios: string[]) => conParteFiltrada(filtrarVentas(filas, medios.length ? { medio: medios } : {}, ''), medios);
const porCodigo = (medios: string[]) => Object.fromEntries(vista(medios).map((f) => [f.codigo, f.total]));

describe('Cierre: filas bajo filtro de medio', () => {
  it('filtro Efectivo: el dividido muestra 7.00 (de 14.50); el total del pie es la suma de las filas', () => {
    const v = vista(['EFECTIVO']);
    expect(porCodigo(['EFECTIVO'])).toEqual({ 'CP-1': 7, 'CP-2': 14.5, 'CP-3': 10 });
    expect(v[0]).toMatchObject({ total: 7, totalCompleto: 14.5 });
    expect(v[1].totalCompleto).toBeUndefined();
    expect(v[2].totalCompleto).toBeUndefined(); // dos renglones del mismo medio: 4 + 6 = su total
    const t = totalesVentas(v, ['EFECTIVO']);
    expect(t.total).toBe(31.5);
    expect(t.total).toBe(v.reduce((a, f) => a + f.total, 0));
    expect(t.porMedio).toEqual({ EFECTIVO: 31.5 });
  });

  it('filtro Yape: el dividido muestra 7.50 (de 14.50)', () => {
    expect(porCodigo(['YAPE'])).toEqual({ 'CP-1': 7.5, 'CP-4': 20 });
    expect(totalesVentas(vista(['YAPE']), ['YAPE']).total).toBe(27.5);
  });

  it('sin filtro todo queda como hoy', () => {
    expect(vista([])).toEqual(filas);
    expect(porCodigo([])).toEqual({ 'CP-1': 14.5, 'CP-2': 14.5, 'CP-3': 10, 'CP-4': 20 });
    const t = totalesVentas(filas);
    expect(t.total).toBe(59);
    expect(t.porMedio).toEqual({ YAPE: 27.5, EFECTIVO: 31.5 });
  });

  it('la suma de las filas visibles de un medio coincide con el total por medio del encabezado sin filtro', () => {
    const sinFiltro = totalesVentas(filas).porMedio;
    for (const m of ['EFECTIVO', 'YAPE']) {
      const filasVistas = vista([m]);
      expect(filasVistas.reduce((a, f) => a + f.total, 0)).toBeCloseTo(sinFiltro[m], 2);
    }
  });

  it('CSV: bajo filtro Efectivo sale la parte con el total completo; sin filtro, el total', () => {
    const cols = ['codigo', 'total'];
    const conFiltro = ventasACsv(vista(['EFECTIVO']), cols);
    expect(conFiltro).toContain('"CP-1","S/ 7.00 (de S/ 14.50)"');
    expect(conFiltro).toContain('"CP-2","S/ 14.50"');
    expect(ventasACsv(vista([]), cols)).toContain('"CP-1","S/ 14.50"');
  });

  it('pantalla: fila y total del pie bajo el filtro Efectivo', () => {
    render(<VentasTurno cobrados={cobrados} ventas={ventas} fecha="2026-12-01" />);
    expect(screen.getByTestId('vt-total')).toHaveTextContent('Total S/ 59.00');
    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Medio de pago/ }));
    fireEvent.click(screen.getByRole('option', { name: /Efectivo/ }));
    const fila1 = screen.getAllByTestId('fila-venta').find((r) => r.textContent?.includes('CP-1'))!;
    expect(within(fila1).getByText('S/ 7.00 (de S/ 14.50)')).toBeTruthy();
    expect(screen.getByTestId('vt-total')).toHaveTextContent('Total en Efectivo S/ 31.50');
  });
});

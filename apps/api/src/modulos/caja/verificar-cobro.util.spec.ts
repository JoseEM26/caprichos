import { mediosAVerificar } from './verificar-cobro.util';
import { efectivoDelRepartidor } from './caja.calculo';
import { repartidorBloqueado } from '../pedidos-admin/ajustar-pago.service';

jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));

describe('VERIFICAR COBRO · regla de cuándo sale', () => {
  const plan = (...f: Array<[string, number]>) => f.map(([medio, monto]) => ({ medio, monto }));

  it('tarjeta siempre; digital solo sin captura legible; efectivo nunca', () => {
    expect(mediosAVerificar('DELIVERY', plan(['TARJETA', 40]), [])).toEqual([{ medio: 'TARJETA', monto: 40, motivo: 'TARJETA', sinCaptura: false }]);
    expect(mediosAVerificar('DELIVERY', plan(['YAPE', 25]), ['YAPE'])).toEqual([{ medio: 'YAPE', monto: 25, motivo: 'DIGITAL_SIN_CAPTURA', sinCaptura: true }]);
    expect(mediosAVerificar('DELIVERY', plan(['YAPE', 25]), [])).toEqual([]);
    expect(mediosAVerificar('DELIVERY', plan(['PLIN', 10], ['TRANSFERENCIA', 5]), ['PLIN'])).toHaveLength(1);
    expect(mediosAVerificar('DELIVERY', plan(['EFECTIVO', 50]), ['EFECTIVO'])).toEqual([]);
  });

  it('un pedido que no es delivery nunca se marca', () => {
    for (const m of ['SALON', 'LLEVAR', null, undefined]) expect(mediosAVerificar(m as any, plan(['TARJETA', 40]), ['TARJETA'])).toEqual([]);
  });

  it('suma los renglones del mismo medio y descarta montos 0', () => {
    expect(mediosAVerificar('DELIVERY', plan(['TARJETA', 10], ['TARJETA', 5.5], ['YAPE', 0]), ['YAPE'])).toEqual([{ medio: 'TARJETA', monto: 15.5, motivo: 'TARJETA', sinCaptura: false }]);
  });
});

describe('efectivoDelRepartidor con alertas pendientes', () => {
  const base = { total: 40, pago_metodo: 'TARJETA', cobros: [], planPago: [] as any[] };
  it('sin alertas: igual que siempre (tarjeta = 0)', () => {
    expect(efectivoDelRepartidor(base)).toBe(0);
    expect(efectivoDelRepartidor({ ...base, verificaciones: [] })).toBe(0);
  });
  it('con alerta PENDIENTE ya no retiene deuda (decisión 03/12); resuelta tampoco', () => {
    expect(efectivoDelRepartidor({ ...base, verificaciones: [{ estado: 'PENDIENTE', monto: 40 }] })).toBe(0);
    expect(efectivoDelRepartidor({ ...base, verificaciones: [{ estado: 'CONFIRMADO', monto: 40 }] })).toBe(0);
  });
  it('mixto: solo el efectivo del plan, la parte con alerta no se exige', () => {
    const p = { ...base, pago_metodo: 'MIXTO', planPago: [{ medio: 'TARJETA', monto: 30 }, { medio: 'EFECTIVO', monto: 10 }], verificaciones: [{ estado: 'PENDIENTE', monto: 30 }] };
    expect(efectivoDelRepartidor(p)).toBe(1000);
  });
});

describe('límite del repartidor (repartidorBloqueado)', () => {
  const hoy = new Date();
  it('libre: pedido de hoy, sin cobro ni liquidación', () => {
    expect(repartidorBloqueado({ cobros: [], liquidado_en: null, entregado_en: hoy, creado_en: hoy })).toBe(false);
  });
  it('bloquea con cobro vigente, liquidado o día anterior; un cobro anulado no cuenta', () => {
    expect(repartidorBloqueado({ cobros: [{ anulado_en: null, pagos: [] }], entregado_en: hoy })).toBe(true);
    expect(repartidorBloqueado({ cobros: [{ anulado_en: new Date() }], entregado_en: hoy })).toBe(false);
    expect(repartidorBloqueado({ cobros: [], liquidado_en: hoy, entregado_en: hoy })).toBe(true);
    expect(repartidorBloqueado({ cobros: [], entregado_en: new Date(hoy.getTime() - 30 * 3600 * 1000) })).toBe(true);
  });
  it('Culqi sigue su propio mensaje (no entra aquí)', () => {
    expect(repartidorBloqueado({ cobros: [{ anulado_en: null, pagos: [{ origen: 'CULQI' }] }], liquidado_en: hoy })).toBe(false);
  });
});

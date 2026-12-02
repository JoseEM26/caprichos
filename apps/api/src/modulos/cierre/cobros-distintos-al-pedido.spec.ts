import { cobrosDistintosAlPedido } from './cierre.util';

const ped = (o: any) => ({ codigo: 'X', cobros: [], planPago: [], ...o });
const cobro = (pagos: Array<[string, number]>, extra: any = {}) => ({ pagos: pagos.map(([medio, monto]) => ({ medio, monto, origen: 'MANUAL' })), ...extra });

describe('cobrosDistintosAlPedido', () => {
  it('CP-W1767: cobro Yape 7.50 + Efectivo 7.00 con plan Efectivo 14.50 (paga con 50) avisa', () => {
    const r = cobrosDistintosAlPedido([
      ped({
        codigo: 'CP-W1767',
        pago_metodo: 'MIXTO',
        pago_preferido: 'EFECTIVO',
        paga_con: 50,
        planPago: [{ medio: 'EFECTIVO', monto: 14.5 }],
        cobros: [cobro([['YAPE', 7.5], ['EFECTIVO', 7]])],
      }),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      codigo: 'CP-W1767',
      cobradoComo: [{ medio: 'YAPE', monto: 7.5 }, { medio: 'EFECTIVO', monto: 7 }],
      pedidoDice: [{ medio: 'EFECTIVO', monto: 14.5 }],
      pagaCon: 50,
    });
  });

  it('carta con medio elegido distinto del cobrado (sin plan, MIXTO/pago_preferido) no avisa', () => {
    expect(
      cobrosDistintosAlPedido([ped({ pago_metodo: 'MIXTO', pago_preferido: 'EFECTIVO', paga_con: 50, cobros: [cobro([['YAPE', 14.5]])] })]),
    ).toEqual([]);
  });

  it('plan igual al cobro no avisa, ni un pago dividido que sí coincide', () => {
    expect(cobrosDistintosAlPedido([ped({ pago_metodo: 'EFECTIVO', planPago: [{ medio: 'EFECTIVO', monto: 14.5 }], cobros: [cobro([['EFECTIVO', 14.5]])] })])).toEqual([]);
    expect(
      cobrosDistintosAlPedido([
        ped({ pago_metodo: 'MIXTO', planPago: [{ medio: 'YAPE', monto: 7.5 }, { medio: 'EFECTIVO', monto: 7 }], cobros: [cobro([['EFECTIVO', 7], ['YAPE', 7.5]])] }),
      ]),
    ).toEqual([]);
  });

  it('pago_metodo concreto contra cobro de otro medio avisa; igual no', () => {
    expect(cobrosDistintosAlPedido([ped({ pago_metodo: 'EFECTIVO', cobros: [cobro([['TARJETA', 84.67]])] })])).toHaveLength(1);
    expect(cobrosDistintosAlPedido([ped({ pago_metodo: 'TARJETA', cobros: [cobro([['TARJETA', 84.67]])] })])).toEqual([]);
  });

  it('mismos medios con montos cruzados avisa; si el total cambió (descuento) no', () => {
    const plan = [{ medio: 'YAPE', monto: 10 }, { medio: 'EFECTIVO', monto: 5 }];
    expect(cobrosDistintosAlPedido([ped({ planPago: plan, cobros: [cobro([['YAPE', 5], ['EFECTIVO', 10]])] })])).toHaveLength(1);
    expect(cobrosDistintosAlPedido([ped({ planPago: plan, cobros: [cobro([['YAPE', 8], ['EFECTIVO', 4]])] })])).toEqual([]);
  });

  it('ignora Culqi, crédito del personal y cobros anulados/ausentes', () => {
    expect(cobrosDistintosAlPedido([ped({ pago_metodo: 'EFECTIVO', cobros: [{ pagos: [{ medio: 'YAPE', monto: 10, origen: 'CULQI' }] }] })])).toEqual([]);
    expect(cobrosDistintosAlPedido([ped({ pago_metodo: 'EFECTIVO', cobros: [cobro([['YAPE', 10]], { credito_personal: true })] })])).toEqual([]);
    expect(cobrosDistintosAlPedido([ped({ pago_metodo: 'EFECTIVO', es_personal: true, cobros: [cobro([['YAPE', 10]])] })])).toEqual([]);
    expect(cobrosDistintosAlPedido([ped({ pago_metodo: 'EFECTIVO', cobros: [] })])).toEqual([]);
  });
});

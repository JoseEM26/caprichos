import { calcularMontosCaja } from './caja.calculo';

/** Pago digital de un crédito del personal saldado en Caja: suma al medio de la caja, una sola vez, y no si se revierte. */
describe('crédito del personal pagado con medio digital en Caja', () => {
  const caja = { id: 1n, fecha: new Date('2026-12-03T00:00:00.000Z'), apertura: 100 };
  const cliente = (movs: any[], consumos: any[]): any => ({
    cobro: { findMany: jest.fn().mockResolvedValue([]) },
    movimientoCaja: { findMany: jest.fn().mockResolvedValue(movs) },
    liquidacion: { findMany: jest.fn().mockResolvedValue([]) },
    pedido: { findMany: jest.fn().mockResolvedValue([]) },
    consumoPersonal: { findMany: jest.fn().mockResolvedValue(consumos) },
  });

  it('Yape y tarjeta suman a su medio y no mueven el efectivo', async () => {
    const c = cliente(
      [{ id: 5n, tipo: 'INFORMATIVO', monto: 30 }, { id: 6n, tipo: 'INFORMATIVO', monto: 12.5 }],
      [{ monto: 10, pago_medio: 'YAPE' }, { monto: 20, pago_medio: 'YAPE' }, { monto: 12.5, pago_medio: 'TARJETA' }],
    );
    const m = await calcularMontosCaja(c, caja);
    expect(m.sistemaYape).toBe(30);
    expect(m.sistemaTarjeta).toBe(12.5);
    expect(m.esperadoEfectivo).toBe(100);
    expect(c.consumoPersonal.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { movimiento_caja_id: { in: [5n, 6n] }, pagado_en: { not: null }, pago_modo: 'CAJA' } }),
    );
  });

  it('sin movimiento informativo (efectivo o revertido) no consulta ni suma nada', async () => {
    const c = cliente([{ id: 7n, tipo: 'INGRESO', monto: 30 }], [{ monto: 30, pago_medio: 'YAPE' }]);
    const m = await calcularMontosCaja(c, caja);
    expect(c.consumoPersonal.findMany).not.toHaveBeenCalled();
    expect(m.sistemaYape).toBe(0);
    expect(m.esperadoEfectivo).toBe(130);
  });
});

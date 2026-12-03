jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
jest.mock('../caja/caja.calculo', () => ({
  ...jest.requireActual('../caja/caja.calculo'),
  bloquearCaja: jest.fn(),
}));
import { PagoPlanService } from '../pedidos/pago-plan.service';
import { bloquearCaja, calcularMontosCaja } from '../caja/caja.calculo';
import { MATRIZ } from '../acceso/permisos';
import { AjustarPagoService } from './ajustar-pago.service';

describe('AjustarPagoService (cambiar o agregar medios de pago, siempre y sin aprobación)', () => {
  const cajero: any = { partyId: 2n, rol: 'CAJERO' };
  const supervisor: any = { partyId: 3n, rol: 'SUPERVISOR' };
  const repartidor: any = { partyId: 50n, rol: 'REPARTIDOR' };
  const mozo: any = { partyId: 60n, rol: 'MOZO' };
  let prisma: any;
  let tx: any;
  let auditoria: any;
  let gateway: any;
  let service: AjustarPagoService;
  let pedidoActual: any;

  const pedido = (extra: any = {}) => ({
    id: 7n, codigo: 'CP-007', estado: 'EN_CAMINO', canal: 'CAJA', party_id: null, repartidor_party_id: 50n, pago_estado: 'PENDIENTE',
    pago_metodo: 'EFECTIVO', pago_preferido: 'EFECTIVO', total: 41, propina: 0, cobro_mozo_en: null, planPago: [], cobros: [], ...extra,
  });
  const cobro = (extra: any = {}) => ({
    id: 90n, caja_id: 5n, total: 41, anulado_en: null, pagos: [{ medio: 'EFECTIVO', monto: 41, propina: 0 }], ...extra,
  });

  beforeEach(() => {
    pedidoActual = pedido();
    tx = {
      pedido: { findUnique: jest.fn(async () => pedidoActual), update: jest.fn() },
      pedidoPagoPlan: { deleteMany: jest.fn(), createMany: jest.fn() },
      cobro: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 500n }) },
      cobroPago: { deleteMany: jest.fn(), createMany: jest.fn() },
      comprobante: { count: jest.fn().mockResolvedValue(0) },
      pedidoEstadoHistorial: { create: jest.fn() },
      consumoPersonal: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn(), count: jest.fn().mockResolvedValue(0) },
      caja: { findFirst: jest.fn().mockResolvedValue({ id: 5n }), findUnique: jest.fn().mockResolvedValue({ id: 9n, estado: 'ABIERTA' }) },
      cobroVerificacion: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn(), count: jest.fn().mockResolvedValue(0), create: jest.fn() },
      voucherPago: { findMany: jest.fn().mockResolvedValue([]) },
      movimientoCaja: { create: jest.fn().mockResolvedValue({ id: 77n }), findUnique: jest.fn().mockResolvedValue(null), update: jest.fn() },
    };
    prisma = {
      pedido: { findUnique: jest.fn(async () => pedidoActual) },
      party: { findMany: jest.fn().mockResolvedValue([{ id: 2n, persona: { nombres: 'Ana', apellidos: 'Paz' } }]) },
      $transaction: jest.fn((fn: any) => fn(tx)),
    };
    (bloquearCaja as jest.Mock).mockResolvedValue({ id: 5n, estado: 'ABIERTA' });
    auditoria = { registrar: jest.fn() };
    gateway = { emitirAdmin: jest.fn() };
    service = new AjustarPagoService(prisma, auditoria, new PagoPlanService(), gateway);
  });

  const yape = [{ medio: 'YAPE', monto: 41 }];

  it('pedido por cobrar: cambia Efectivo → Yape sin código ni aprobación; audita CAMBIO_PAGO, historial y socket', async () => {
    const r = await service.ajustar('7', { plan: yape, motivo: 'pagó con Yape' }, cajero, '1.2.3.4');
    expect(tx.pedido.update.mock.calls[0][0].data).toMatchObject({ pago_metodo: 'YAPE', pago_preferido: 'YAPE', paga_con: null });
    expect(tx.pedidoPagoPlan.deleteMany).toHaveBeenCalled();
    expect(tx.pedidoPagoPlan.createMany).not.toHaveBeenCalled();
    expect(tx.cobroPago.createMany).not.toHaveBeenCalled();
    expect(tx.pedidoEstadoHistorial.create.mock.calls[0][0].data.motivo).toContain('Efectivo 41.00 → Yape 41.00');
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        accion: 'CAMBIO_PAGO', partyId: 2n, ip: '1.2.3.4', motivo: 'pagó con Yape',
        antes: { plan: 'Efectivo 41.00' },
        despues: expect.objectContaining({ plan: 'Yape 41.00', estado_pedido: 'EN_CAMINO', rol: 'CAJERO', ajuste_posterior_al_cierre: false }),
      }),
    );
    expect(gateway.emitirAdmin).toHaveBeenCalledWith('pedido:pago', expect.objectContaining({ id: '7', cambio: 'pago_ajustado' }));
    expect(r).toMatchObject({ ok: true, mensaje: 'Pago actualizado', modificadoPor: 'Ana Paz' });
  });

  it('agregar otro medio (pago dividido): guarda los renglones, deja el efectivo y valida «paga con»', async () => {
    const mixto = [{ medio: 'YAPE', monto: 20 }, { medio: 'EFECTIVO', monto: 21 }];
    await service.ajustar('7', { plan: mixto, pagaCon: 50 }, cajero);
    expect(tx.pedidoPagoPlan.createMany.mock.calls[0][0].data).toHaveLength(2);
    expect(tx.pedido.update.mock.calls[0][0].data).toMatchObject({ pago_metodo: 'YAPE', paga_con: 50 });
    await expect(service.ajustar('7', { plan: mixto, pagaCon: 10 }, cajero)).rejects.toMatchObject({ response: { codigo: 'PAGA_CON_INVALIDO' } });
  });

  it('medios apagados en Caja: un medio NUEVO se rechaza (también al repartidor); con su comprobante, o si el pedido ya lo tenía, pasa', async () => {
    tx.parametro = { findUnique: jest.fn().mockResolvedValue({ valor: { CAJA: { YAPE: false } } }) };
    tx.voucherPago = { findMany: jest.fn().mockResolvedValue([]) };
    await expect(service.ajustar('7', { plan: yape }, cajero)).rejects.toMatchObject({ response: { codigo: 'MEDIO_NO_DISPONIBLE', mensaje: 'Yape no está disponible ahora' } });
    await expect(service.ajustar('7', { plan: yape }, repartidor, undefined, 'REPARTIDOR')).rejects.toMatchObject({ response: { codigo: 'MEDIO_NO_DISPONIBLE' } });
    expect(tx.pedido.update).not.toHaveBeenCalled();
    // ya pagado: el pedido trae el voucher de Yape
    tx.voucherPago.findMany.mockResolvedValue([{ medio: 'YAPE' }]);
    await expect(service.ajustar('7', { plan: yape }, cajero)).resolves.toMatchObject({ ok: true });
    // el efectivo nunca tiene comprobante: apagado sigue rechazándose si es nuevo
    tx.parametro.findUnique.mockResolvedValue({ valor: { CAJA: { EFECTIVO: false, YAPE: false } } });
    pedidoActual = pedido({ pago_metodo: 'YAPE', pago_preferido: 'YAPE' });
    await expect(service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 41 }] }, cajero)).rejects.toMatchObject({ response: { codigo: 'MEDIO_NO_DISPONIBLE' } });
  });

  it('suma distinta del total, medio inválido, mismo plan o plan vacío: 400', async () => {
    await expect(service.ajustar('7', { plan: [{ medio: 'YAPE', monto: 30 }] }, cajero)).rejects.toMatchObject({ response: { codigo: 'PLAN_PAGO_NO_CUADRA' } });
    await expect(service.ajustar('7', { plan: [{ medio: 'BITCOIN', monto: 41 }] }, cajero)).rejects.toMatchObject({ response: { codigo: 'PLAN_PAGO_MEDIO_INVALIDO' } });
    await expect(service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 41 }] }, cajero)).rejects.toMatchObject({ response: { codigo: 'SIN_CAMBIO' } });
    await expect(service.ajustar('7', { plan: [] }, cajero)).rejects.toMatchObject({ response: { codigo: 'PLAN_PAGO_INVALIDO' } });
    expect(tx.pedido.update).not.toHaveBeenCalled();
  });

  describe('renglones pagados por Culqi', () => {
    const conCulqi = (pagos: any[], total = 41) => {
      pedidoActual = pedido({ pago_estado: 'PAGADO', estado: 'ENTREGADO', total, cobros: [cobro({ total, pagos })] });
      tx.cobro.findFirst.mockResolvedValue({ caja_id: 5n });
    };

    it('cobro 100% Culqi: cambiar de medio, quitar o reasignar el renglón responde 409 PAGO_CULQI_NO_EDITABLE y no escribe nada', async () => {
      conCulqi([{ medio: 'YAPE', monto: 41, propina: 0, origen: 'CULQI' }]);
      await expect(service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 41 }] }, cajero)).rejects.toMatchObject({
        response: { codigo: 'PAGO_CULQI_NO_EDITABLE', mensaje: expect.stringContaining('Devolver por Culqi') },
      });
      await expect(service.ajustar('7', { plan: [{ medio: 'YAPE', monto: 20 }, { medio: 'EFECTIVO', monto: 21 }] }, cajero)).rejects.toMatchObject({ response: { codigo: 'PAGO_CULQI_NO_EDITABLE' } });
      expect(tx.cobroPago.deleteMany).not.toHaveBeenCalled();
      expect(tx.cobroPago.createMany).not.toHaveBeenCalled();
      expect(tx.pedido.update).not.toHaveBeenCalled();
    });

    it('Culqi + manual: ajusta solo el manual; el renglón CULQI no se borra ni se recrea y lo nuevo nace MANUAL', async () => {
      conCulqi([
        { medio: 'YAPE', monto: 20, propina: 0, origen: 'CULQI' },
        { medio: 'EFECTIVO', monto: 21, propina: 0, origen: 'MANUAL' },
      ]);
      await service.ajustar('7', { plan: [{ medio: 'YAPE', monto: 20 }, { medio: 'PLIN', monto: 21 }] }, cajero);
      expect(tx.cobroPago.deleteMany).toHaveBeenCalledWith({ where: { cobro_id: 90n, origen: 'MANUAL' } });
      const filas = tx.cobroPago.createMany.mock.calls[0][0].data;
      expect(filas).toHaveLength(1);
      expect(filas[0]).toMatchObject({ medio: 'PLIN', origen: 'MANUAL' });
      expect(Number(filas[0].monto)).toBe(21);
    });

    it('el manual no puede tocar el medio ni el monto del Culqi aunque el total cuadre', async () => {
      conCulqi([
        { medio: 'YAPE', monto: 20, propina: 0, origen: 'CULQI' },
        { medio: 'EFECTIVO', monto: 21, propina: 0, origen: 'MANUAL' },
      ]);
      await expect(service.ajustar('7', { plan: [{ medio: 'YAPE', monto: 30 }, { medio: 'EFECTIVO', monto: 11 }] }, cajero)).rejects.toMatchObject({ response: { codigo: 'PAGO_CULQI_NO_EDITABLE' } });
    });

    it('caja cerrada con un cobro Culqi: tampoco se puede cambiar', async () => {
      conCulqi([{ medio: 'TARJETA', monto: 41, propina: 0, origen: 'CULQI' }]);
      (bloquearCaja as jest.Mock).mockResolvedValue({ id: 5n, estado: 'CERRADA' });
      await expect(service.ajustar('7', { plan: yape }, cajero)).rejects.toMatchObject({ response: { codigo: 'PAGO_CULQI_NO_EDITABLE' } });
    });
  });

  describe('crédito del personal: el dinero real entra al cierre UNA sola vez (cobro, nunca cobro + movimiento)', () => {
    const credito = (extra: any = {}) => ({ id: 31n, monto: 6, pagado_en: null, pago_modo: null, movimiento_caja_id: null, ...extra });
    const personal = (extra: any = {}) => pedido({ pago_estado: 'PAGADO', pago_metodo: 'CREDITO_PERSONAL', pago_preferido: null, total: 6, ...extra });

    /** Cierre real (calcularMontosCaja) con lo que el servicio escribió: cobros creados + ingresos previos no anulados. */
    const cierre = async (ingresosPrevios: Array<{ id: bigint; monto: number }> = []) => {
      const anulados = new Set(tx.movimientoCaja.update.mock.calls.map((c: any) => c[0].where.id));
      const cobrosCreados = tx.cobro.create.mock.calls.map((c: any, i: number) => ({
        ...c[0].data, id: 500n, anulado_en: null,
        pagos: tx.cobroPago.createMany.mock.calls[i][0].data,
      }));
      const nuevosMov = tx.movimientoCaja.create.mock.calls.map((c: any) => ({ ...c[0].data, anulado_en: null }));
      const movs = [...ingresosPrevios.filter((m) => !anulados.has(m.id)).map((m) => ({ tipo: 'INGRESO', monto: m.monto, anulado_en: null })), ...nuevosMov];
      const cliente: any = {
        cobro: { findMany: jest.fn(async (a: any) => (a.where.anulado_en === null ? cobrosCreados : [])) },
        movimientoCaja: { findMany: jest.fn(async () => movs) },
        liquidacion: { findMany: jest.fn(async () => []) },
        pedido: { findMany: jest.fn(async () => []) },
      };
      return calcularMontosCaja(cliente, { id: 5n, fecha: new Date('2026-12-01T00:00:00Z'), apertura: 0 });
    };

    it('pendiente → Yape: crea el cobro vigente (solo filas), salda el consumo y no crea movimiento', async () => {
      pedidoActual = personal();
      tx.consumoPersonal.findUnique.mockResolvedValue(credito());
      const r = await service.ajustar('7', { plan: [{ medio: 'YAPE', monto: 6 }] }, cajero);
      expect(tx.cobro.create.mock.calls[0][0].data).toMatchObject({ pedido_id: 7n, caja_id: 5n, credito_personal: false, cobrado_por: 2n });
      expect(Number(tx.cobro.create.mock.calls[0][0].data.total)).toBe(6);
      expect(tx.cobroPago.createMany.mock.calls[0][0].data[0]).toMatchObject({ cobro_id: 500n, medio: 'YAPE', origen: 'MANUAL' });
      expect(tx.consumoPersonal.update.mock.calls[0][0]).toMatchObject({
        where: { id: 31n },
        data: { pagado_por: 2n, pago_modo: 'CAJA', pago_medio: 'YAPE', pago_motivo: 'Pagó al cambiar el método de pago' },
      });
      expect(tx.movimientoCaja.create).not.toHaveBeenCalled();
      expect(tx.pedidoEstadoHistorial.create.mock.calls[0][0].data.motivo).toContain('crédito del personal saldado');
      expect(r.cobroActualizado).toBe(true);
      const m = await cierre();
      expect(m.sistemaYape).toBe(6);
      expect(m.esperadoEfectivo).toBe(0);
    });

    it('pendiente → Efectivo (con paga con): el cobro lleva el efectivo con recibido/vuelto; sin INGRESO', async () => {
      pedidoActual = personal();
      tx.consumoPersonal.findUnique.mockResolvedValue(credito());
      await service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 6 }], pagaCon: 10 }, cajero);
      const fila = tx.cobroPago.createMany.mock.calls[0][0].data[0];
      expect(fila).toMatchObject({ medio: 'EFECTIVO' });
      expect(Number(fila.recibido)).toBe(10);
      expect(Number(fila.vuelto)).toBe(4);
      expect(tx.movimientoCaja.create).not.toHaveBeenCalled();
      expect((await cierre()).esperadoEfectivo).toBe(6);
    });

    it('pendiente → mixto: un renglón por medio, consumo MIXTO', async () => {
      pedidoActual = personal();
      tx.consumoPersonal.findUnique.mockResolvedValue(credito());
      await service.ajustar('7', { plan: [{ medio: 'YAPE', monto: 4 }, { medio: 'EFECTIVO', monto: 2 }] }, cajero);
      expect(tx.cobroPago.createMany.mock.calls[0][0].data.map((f: any) => f.medio)).toEqual(['YAPE', 'EFECTIVO']);
      expect(tx.consumoPersonal.update.mock.calls[0][0].data.pago_medio).toBe('MIXTO');
      const m = await cierre();
      expect(m.sistemaYape).toBe(4);
      expect(m.esperadoEfectivo).toBe(2);
    });

    it('ya saldado «ahora» con YAPE (sin cobro) → Efectivo: cobro creado, pago_medio actualizado, sin movimiento; el efectivo cuenta una vez', async () => {
      pedidoActual = personal({ pago_metodo: 'YAPE', pago_preferido: 'YAPE' });
      tx.consumoPersonal.findUnique.mockResolvedValue(credito({ pagado_en: new Date(), pago_modo: 'CAJA', pago_medio: 'YAPE' }));
      const r = await service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 6 }] }, cajero);
      expect(tx.consumoPersonal.update.mock.calls[0][0].data).toEqual({ pago_medio: 'EFECTIVO' });
      expect(tx.movimientoCaja.create).not.toHaveBeenCalled();
      expect(r.cobroActualizado).toBe(true);
      const m = await cierre();
      expect(m.esperadoEfectivo).toBe(6);
      expect(m.sistemaYape).toBe(0);
    });

    it('ya saldado en EFECTIVO con INGRESO propio (Pagar ahora) → Yape: el INGRESO se anula y el cobro lleva el dinero (antes 6 efectivo, después 6 Yape y 0 efectivo)', async () => {
      pedidoActual = personal({ pago_metodo: 'EFECTIVO' });
      tx.consumoPersonal.findUnique.mockResolvedValue(credito({ pagado_en: new Date(), pago_modo: 'CAJA', pago_medio: 'EFECTIVO', movimiento_caja_id: 70n }));
      tx.movimientoCaja.findUnique.mockResolvedValue({ monto: 6, anulado_en: null, caja: { estado: 'ABIERTA' } });
      const ingreso = { id: 70n, monto: 6 };
      const antes = await calcularMontosCaja(
        { cobro: { findMany: async () => [] }, movimientoCaja: { findMany: async () => [{ tipo: 'INGRESO', monto: 6, anulado_en: null }] }, liquidacion: { findMany: async () => [] }, pedido: { findMany: async () => [] } } as any,
        { id: 5n, fecha: new Date('2026-12-01T00:00:00Z'), apertura: 0 },
      );
      expect(antes.esperadoEfectivo).toBe(6);
      await service.ajustar('7', { plan: [{ medio: 'YAPE', monto: 6 }] }, cajero);
      expect(tx.movimientoCaja.update.mock.calls[0][0]).toMatchObject({ where: { id: 70n }, data: { motivo_anulacion: expect.any(String) } });
      expect(tx.movimientoCaja.update.mock.calls[0][0].data.anulado_en).toBeInstanceOf(Date);
      const despues = await cierre([ingreso]);
      expect(despues.esperadoEfectivo).toBe(0);
      expect(despues.sistemaYape).toBe(6);
    });

    it('INGRESO previo + cambio a Efectivo: el efectivo sigue contando UNA sola vez (INGRESO anulado, cobro nuevo)', async () => {
      pedidoActual = personal({ pago_metodo: 'EFECTIVO' });
      tx.consumoPersonal.findUnique.mockResolvedValue(credito({ pagado_en: new Date(), pago_modo: 'CAJA', pago_medio: 'EFECTIVO', movimiento_caja_id: 70n }));
      tx.movimientoCaja.findUnique.mockResolvedValue({ monto: 6, anulado_en: null, caja: { estado: 'ABIERTA' } });
      await service.ajustar('7', { plan: [{ medio: 'YAPE', monto: 3 }, { medio: 'EFECTIVO', monto: 3 }] }, cajero);
      const m = await cierre([{ id: 70n, monto: 6 }]);
      expect(m.esperadoEfectivo).toBe(3);
      expect(m.sistemaYape).toBe(3);
    });

    it('INGRESO compartido (Pagar consumos de varios) o de caja cerrada: no se anula; se compensa con un EGRESO y se avisa', async () => {
      pedidoActual = personal({ pago_metodo: 'EFECTIVO' });
      tx.consumoPersonal.findUnique.mockResolvedValue(credito({ pagado_en: new Date(), pago_modo: 'CAJA', pago_medio: 'EFECTIVO', movimiento_caja_id: 70n }));
      tx.movimientoCaja.findUnique.mockResolvedValue({ monto: 20, anulado_en: null, caja: { estado: 'ABIERTA' } });
      tx.consumoPersonal.count.mockResolvedValue(2);
      const r = await service.ajustar('7', { plan: yape.map((f) => ({ ...f, monto: 6 })) }, cajero);
      expect(tx.movimientoCaja.update).not.toHaveBeenCalled();
      expect(tx.movimientoCaja.create.mock.calls[0][0].data).toMatchObject({ tipo: 'EGRESO', caja_id: 5n });
      expect(Number(tx.movimientoCaja.create.mock.calls[0][0].data.monto)).toBe(6);
      expect(r.avisos.join(' ')).toContain('egreso de ajuste');
    });

    it('sin caja abierta: 409 CAJA_CERRADA «Abre la caja para registrar el cobro» y no se cambia nada', async () => {
      pedidoActual = personal();
      tx.consumoPersonal.findUnique.mockResolvedValue(credito());
      tx.caja.findFirst.mockResolvedValue(null);
      await expect(service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 6 }] }, cajero)).rejects.toMatchObject({
        response: { codigo: 'CAJA_CERRADA', mensaje: 'Abre la caja para registrar el cobro' },
      });
      expect(tx.consumoPersonal.update).not.toHaveBeenCalled();
      expect(tx.cobro.create).not.toHaveBeenCalled();
    });

    it('consumo descontado por planilla: no hay dinero de caja que mover (ni cobro ni consumo tocado)', async () => {
      pedidoActual = personal({ pago_metodo: 'YAPE' });
      tx.consumoPersonal.findUnique.mockResolvedValue(credito({ pagado_en: new Date(), pago_modo: 'PLANILLA' }));
      await service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 6 }] }, cajero);
      expect(tx.cobro.create).not.toHaveBeenCalled();
      expect(tx.consumoPersonal.update).not.toHaveBeenCalled();
    });

    it('con cobro vigente: reasigna renglones, actualiza el pago_medio del consumo y NO crea cobro ni ingreso', async () => {
      pedidoActual = personal({ pago_metodo: 'YAPE', cobros: [cobro({ total: 6, pagos: [{ medio: 'YAPE', monto: 6, propina: 0 }] })] });
      tx.cobro.findFirst.mockResolvedValue({ caja_id: 5n });
      tx.consumoPersonal.findUnique.mockResolvedValue(credito({ pagado_en: new Date(), pago_modo: 'CAJA', pago_medio: 'YAPE' }));
      await service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 6 }] }, cajero);
      expect(tx.cobro.create).not.toHaveBeenCalled();
      expect(tx.movimientoCaja.create).not.toHaveBeenCalled();
      expect(tx.cobroPago.createMany).toHaveBeenCalledTimes(1);
      expect(tx.consumoPersonal.update.mock.calls[0][0].data).toEqual({ pago_medio: 'EFECTIVO' });
    });

    it('pedido sin consumo: no se toca ningún consumo, cobro nuevo ni caja', async () => {
      await service.ajustar('7', { plan: yape }, cajero);
      expect(tx.consumoPersonal.update).not.toHaveBeenCalled();
      expect(tx.cobro.create).not.toHaveBeenCalled();
      expect(tx.movimientoCaja.create).not.toHaveBeenCalled();
    });
  });

  describe('caja ya CERRADA: el cobro no se toca y no se compensa; solo INFORMATIVO + aviso', () => {
    const cerrada = (pagos: any[]) => {
      pedidoActual = pedido({ pago_estado: 'PAGADO', estado: 'ENTREGADO', cobros: [cobro({ pagos })] });
      tx.cobro.findFirst.mockResolvedValue({ caja_id: 5n });
      (bloquearCaja as jest.Mock).mockImplementation(async (_t: any, id: bigint) => (id === 5n ? { id: 5n, estado: 'CERRADA', fecha: new Date('2026-11-30T00:00:00Z') } : { id: 9n, estado: 'ABIERTA' }));
    };
    afterEach(() => (bloquearCaja as jest.Mock).mockReset());

    const cierreHoy = async (movs: any[]) =>
      (
        await calcularMontosCaja(
          { cobro: { findMany: async () => [] }, movimientoCaja: { findMany: async () => movs }, liquidacion: { findMany: async () => [] }, pedido: { findMany: async () => [] } } as any,
          { id: 9n, fecha: new Date('2026-12-01T00:00:00Z'), apertura: 100 },
        )
      ).esperadoEfectivo;

    it('entra más efectivo (Yape → Efectivo): NUNCA ingreso; solo INFORMATIVO con el detalle, aviso y el efectivo esperado de hoy no cambia', async () => {
      cerrada([{ medio: 'YAPE', monto: 41, propina: 0 }]);
      const antes = await cierreHoy([]);
      const r = await service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 41 }] }, cajero);
      expect(tx.movimientoCaja.create).toHaveBeenCalledTimes(1);
      const mov = tx.movimientoCaja.create.mock.calls[0][0].data;
      expect(mov).toMatchObject({ caja_id: 9n, tipo: 'INFORMATIVO' });
      expect(mov.motivo).toContain('Informativo: cambio de método de pago CP-007 (caja del 30/11 ya cerrada): Yape 41.00 → Efectivo 41.00; efectivo +S/ 41.00 en esa caja (no se compensa: ya se contó en su cierre)');
      expect(Number(mov.monto)).toBe(41);
      expect(await cierreHoy([{ ...mov, anulado_en: null }])).toBe(antes);
      expect(tx.cobroPago.createMany).not.toHaveBeenCalled();
      expect(tx.cobroPago.deleteMany).not.toHaveBeenCalled();
      expect(r.cobroActualizado).toBe(false);
      expect(r.avisos.join(' ')).toContain('el administrador debe anular el cobro y volver a cobrar');
      expect(tx.pedidoEstadoHistorial.create.mock.calls[0][0].data.motivo).toContain('anular el cobro y volver a cobrar');
    });

    it('sale efectivo (Efectivo → Yape, o mixto): tampoco egreso; INFORMATIVO por el valor absoluto de la diferencia', async () => {
      cerrada([{ medio: 'EFECTIVO', monto: 41, propina: 0 }]);
      await service.ajustar('7', { plan: yape }, cajero);
      expect(tx.movimientoCaja.create.mock.calls[0][0].data).toMatchObject({ caja_id: 9n, tipo: 'INFORMATIVO' });
      expect(Number(tx.movimientoCaja.create.mock.calls[0][0].data.monto)).toBe(41);
      expect(tx.movimientoCaja.create.mock.calls[0][0].data.motivo).toContain('efectivo -S/ 41.00');
      tx.movimientoCaja.create.mockClear();
      await service.ajustar('7', { plan: [{ medio: 'YAPE', monto: 21 }, { medio: 'EFECTIVO', monto: 20 }] }, cajero);
      expect(tx.movimientoCaja.create.mock.calls[0][0].data.tipo).toBe('INFORMATIVO');
      expect(Number(tx.movimientoCaja.create.mock.calls[0][0].data.monto)).toBe(21);
    });

    it('solo cambia lo digital (Yape → Tarjeta): INFORMATIVO con la parte digital', async () => {
      cerrada([{ medio: 'YAPE', monto: 41, propina: 0 }]);
      await service.ajustar('7', { plan: [{ medio: 'TARJETA', monto: 41 }] }, cajero);
      const mov = tx.movimientoCaja.create.mock.calls[0][0].data;
      expect(mov).toMatchObject({ caja_id: 9n, tipo: 'INFORMATIVO' });
      expect(Number(mov.monto)).toBe(41);
      expect(mov.motivo).toContain('Yape 41.00 → Tarjeta 41.00');
    });

    it('sin caja de hoy abierta: ningún movimiento, solo el aviso y la nota de historial', async () => {
      cerrada([{ medio: 'YAPE', monto: 41, propina: 0 }]);
      tx.caja.findUnique.mockResolvedValue(null);
      const r = await service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 41 }] }, cajero);
      expect(tx.movimientoCaja.create).not.toHaveBeenCalled();
      expect(r.avisos.join(' ')).toContain('anular el cobro y volver a cobrar');
      expect(tx.pedidoEstadoHistorial.create.mock.calls[0][0].data.motivo).toContain('el cierre de esa caja no cambia');
      expect(r.ajustePosteriorAlCierre).toBe(true);
    });
  });

  it('cobro parcial (cubre menos que el pedido): no se reasigna, cobroActualizado false con aviso y nota en el historial', async () => {
    pedidoActual = pedido({ pago_estado: 'PAGADO', cobros: [cobro({ total: 20, pagos: [{ medio: 'YAPE', monto: 20, propina: 0 }] })] });
    tx.cobro.findFirst.mockResolvedValue({ caja_id: 5n });
    const r = await service.ajustar('7', { plan: [{ medio: 'EFECTIVO', monto: 41 }] }, cajero);
    expect(r.cobroActualizado).toBe(false);
    expect(tx.cobroPago.createMany).not.toHaveBeenCalled();
    expect(r.avisos.join(' ')).toContain('solo una parte del pedido');
    expect(tx.pedidoEstadoHistorial.create.mock.calls[0][0].data.motivo).toContain('cobro parcial');
  });

  it('pedido anulado: se rechaza; entregado, en cocina y listo: se permite', async () => {
    pedidoActual = pedido({ estado: 'ANULADO' });
    await expect(service.ajustar('7', { plan: yape }, cajero)).rejects.toMatchObject({ response: { codigo: 'PEDIDO_ANULADO' } });
    for (const estado of ['ENTREGADO', 'COLA', 'LISTO']) {
      pedidoActual = pedido({ estado });
      await expect(service.ajustar('7', { plan: yape }, cajero)).resolves.toMatchObject({ ok: true });
    }
  });

  it('pedido PAGADO con Cobro vigente: reasigna los renglones del MISMO cobro (sin anular ni recobrar), con propina y vuelto', async () => {
    pedidoActual = pedido({ pago_estado: 'PAGADO', estado: 'ENTREGADO', propina: 4, total: 41, cobros: [cobro({ pagos: [{ medio: 'EFECTIVO', monto: 41, propina: 4 }] })] });
    tx.cobro.findFirst.mockResolvedValue({ caja_id: 5n });
    const r = await service.ajustar('7', { plan: [{ medio: 'YAPE', monto: 20 }, { medio: 'EFECTIVO', monto: 25 }], pagaCon: 30 }, supervisor);
    expect(bloquearCaja).toHaveBeenCalledWith(tx, 5n);
    expect(tx.cobroPago.deleteMany).toHaveBeenCalledWith({ where: { cobro_id: 90n, origen: 'MANUAL' } });
    const filas = tx.cobroPago.createMany.mock.calls[0][0].data;
    expect(filas.map((f: any) => f.medio)).toEqual(['YAPE', 'EFECTIVO']);
    // entregado por medio = monto + propina; suma de propinas = 4
    expect(filas.reduce((a: number, f: any) => a + Number(f.monto) + Number(f.propina), 0)).toBeCloseTo(45, 2);
    expect(filas.reduce((a: number, f: any) => a + Number(f.propina), 0)).toBeCloseTo(4, 2);
    expect(Number(filas[1].recibido)).toBe(30);
    expect(Number(filas[1].vuelto)).toBe(5);
    expect(tx.pedido.update.mock.calls[0][0].data).toMatchObject({ pago_metodo: 'MIXTO' });
    expect(r.cobroActualizado).toBe(true);
    expect(r.antes).toEqual([{ medio: 'EFECTIVO', monto: 45 }]);
  });

  it('con comprobante emitido avisa que conserva el medio original (no se reemite)', async () => {
    pedidoActual = pedido({ pago_estado: 'PAGADO', cobros: [cobro()] });
    tx.cobro.findFirst.mockResolvedValue({ caja_id: 5n });
    tx.comprobante.count.mockResolvedValue(1);
    const r = await service.ajustar('7', { plan: yape }, cajero);
    expect(r.avisos).toContain('El comprobante ya emitido conserva el medio original');
  });

  it('pedido de una caja ya CERRADA: no bloquea, no toca el cobro y queda marcado como ajuste posterior al cierre', async () => {
    pedidoActual = pedido({ pago_estado: 'PAGADO', estado: 'ENTREGADO', cobros: [cobro()] });
    tx.cobro.findFirst.mockResolvedValue({ caja_id: 5n });
    (bloquearCaja as jest.Mock).mockResolvedValue({ id: 5n, estado: 'CERRADA' });
    const r = await service.ajustar('7', { plan: yape }, cajero);
    expect(tx.cobroPago.createMany).not.toHaveBeenCalled();
    expect(r.ajustePosteriorAlCierre).toBe(true);
    expect(r.avisos.join(' ')).toContain('día cerrado');
    expect(auditoria.registrar.mock.calls[0][0].despues).toMatchObject({ ajuste_posterior_al_cierre: true, cobro_actualizado: false });
    expect(tx.pedidoEstadoHistorial.create.mock.calls[0][0].data.motivo).toContain('ajuste posterior al cierre');
  });

  it('cobro por mozo aún sin cobrar: Caja ve el medio nuevo', async () => {
    pedidoActual = pedido({ cobro_mozo_en: new Date() });
    await service.ajustar('7', { plan: yape }, cajero);
    expect(tx.pedido.update.mock.calls[0][0].data).toMatchObject({ cobro_mozo_medio: 'YAPE' });
  });

  it('repartidor: su pedido asignado sí (hecho por el repartidor y aviso en vivo); otro 403', async () => {
    await service.ajustar('7', { plan: yape }, repartidor);
    expect(tx.pedidoEstadoHistorial.create.mock.calls[0][0].data.motivo).toContain('por el repartidor');
    expect(gateway.emitirAdmin).toHaveBeenCalledWith('cambio-cobro:solicitud', expect.objectContaining({ estado: 'APROBADA' }));
    pedidoActual = pedido({ repartidor_party_id: 99n });
    await expect(service.ajustar('7', { plan: yape }, repartidor)).rejects.toMatchObject({ status: 403, response: { codigo: 'PEDIDO_AJENO' } });
  });

  it('mozo: solo los pedidos que él tomó', async () => {
    pedidoActual = pedido({ canal: 'MOZO', party_id: 60n, repartidor_party_id: null });
    await expect(service.ajustar('7', { plan: yape }, mozo)).resolves.toMatchObject({ ok: true });
    pedidoActual = pedido({ canal: 'MOZO', party_id: 61n, repartidor_party_id: null });
    await expect(service.ajustar('7', { plan: yape }, mozo)).rejects.toMatchObject({ status: 403 });
  });

  it('mozo y delivery: el que él tomó (canal MOZO) sí; el de la carta/bot (otro canal) o de otro compañero, 403 PEDIDO_AJENO', async () => {
    pedidoActual = pedido({ canal: 'MOZO', party_id: 60n, repartidor_party_id: null, modalidad: 'DELIVERY' });
    await expect(service.ajustar('7', { plan: yape }, mozo)).resolves.toMatchObject({ ok: true });
    pedidoActual = pedido({ canal: 'WEB', party_id: 60n, repartidor_party_id: null, modalidad: 'DELIVERY' });
    await expect(service.ajustar('7', { plan: yape }, mozo)).rejects.toMatchObject({ status: 403, response: { codigo: 'PEDIDO_AJENO' } });
  });

  it('permisos: Caja, Admin, Supervisor, Mozo y Repartidor lo tienen; cocina y almacén no', () => {
    for (const rol of ['ADMIN', 'CAJERO', 'SUPERVISOR', 'MOZO', 'REPARTIDOR']) expect(MATRIZ[rol]).toContain('pedidos/ajustar_pago');
    for (const rol of ['COCINA', 'ALMACEN']) expect(MATRIZ[rol] ?? []).not.toContain('pedidos/ajustar_pago');
  });
});

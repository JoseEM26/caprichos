jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
jest.mock('../caja/caja.calculo', () => ({
  ...jest.requireActual('../caja/caja.calculo'),
  bloquearCaja: jest.fn(),
}));
import { PagoPlanService } from '../pedidos/pago-plan.service';
import { bloquearCaja, calcularMontosCaja } from '../caja/caja.calculo';
import { AjustarPagoService } from '../pedidos-admin/ajustar-pago.service';

/**
 * Invariantes del cierre de caja: un día simulado en un mini Prisma en memoria. Cada escenario compara el cierre real
 * (calcularMontosCaja sobre cobro + cobro_pago + movimiento_caja) con la VERDAD FÍSICA definida a mano: el efectivo que
 * hay en el cajón y lo que entró por cada medio digital. Los cobros se siembran con la misma forma que escriben
 * CobrosService (renglón por medio, monto = venta, propina aparte, recibido/vuelto) y «Pagar ahora» del personal.
 */
describe('Cierre de caja cuadra con la verdad física (día simulado)', () => {
  const cajero: any = { partyId: 2n, rol: 'CAJERO' };
  const dec = (n: number) => n; // Number() sirve igual que Decimal para el cálculo y los servicios
  const r2 = (n: number) => Math.round(n * 100) / 100;

  let db: any;
  let seq: bigint;
  let service: AjustarPagoService;
  const A = 5n; // caja del cobro
  const H = 9n; // caja de hoy

  const nuevoId = () => ++seq;

  const iniciar = (cajaA: 'ABIERTA' | 'CERRADA' = 'ABIERTA') => {
    seq = 1000n;
    db = {
      cajas: [
        { id: A, estado: cajaA, fecha: new Date('2026-11-30T00:00:00Z'), apertura: 0 },
        ...(cajaA === 'CERRADA' ? [{ id: H, estado: 'ABIERTA', fecha: new Date('2026-12-01T00:00:00Z'), apertura: 100 }] : []),
      ],
      pedidos: new Map<bigint, any>(),
      planes: [] as any[],
      cobros: [] as any[],
      pagos: [] as any[],
      movs: [] as any[],
      consumos: [] as any[],
      historial: [] as any[],
    };
  };

  const pedidoCompleto = (id: bigint) => {
    const p = db.pedidos.get(id);
    return {
      ...p,
      planPago: db.planes.filter((x: any) => x.pedido_id === id).sort((a: any, b: any) => a.orden - b.orden),
      cobros: db.cobros.filter((c: any) => c.pedido_id === id).map((c: any) => ({ ...c, pagos: db.pagos.filter((g: any) => g.cobro_id === c.id) })),
    };
  };

  const construirTx = () => ({
    pedido: {
      findUnique: jest.fn(async ({ where }: any) => (db.pedidos.has(where.id) ? pedidoCompleto(where.id) : null)),
      update: jest.fn(async ({ where, data }: any) => Object.assign(db.pedidos.get(where.id), data)),
    },
    pedidoPagoPlan: {
      deleteMany: jest.fn(async ({ where }: any) => {
        db.planes = db.planes.filter((x: any) => x.pedido_id !== where.pedido_id);
      }),
      createMany: jest.fn(async ({ data }: any) => {
        db.planes.push(...data.map((d: any, i: number) => ({ orden: i, ...d })));
      }),
    },
    cobro: {
      findFirst: jest.fn(async ({ where }: any) => db.cobros.find((c: any) => c.pedido_id === where.pedido_id && c.anulado_en == null) ?? null),
      create: jest.fn(async ({ data }: any) => {
        const c = { id: nuevoId(), anulado_en: null, ...data };
        db.cobros.push(c);
        return { id: c.id };
      }),
    },
    cobroPago: {
      deleteMany: jest.fn(async ({ where }: any) => {
        db.pagos = db.pagos.filter((g: any) => !(g.cobro_id === where.cobro_id && (!where.origen || g.origen === where.origen)));
      }),
      createMany: jest.fn(async ({ data }: any) => {
        db.pagos.push(...data.map((d: any) => ({ id: nuevoId(), ...d })));
      }),
    },
    comprobante: { count: jest.fn().mockResolvedValue(0) },
    pedidoEstadoHistorial: { create: jest.fn(async ({ data }: any) => db.historial.push(data)) },
    consumoPersonal: {
      findUnique: jest.fn(async ({ where }: any) => db.consumos.find((c: any) => c.pedido_id === where.pedido_id) ?? null),
      update: jest.fn(async ({ where, data }: any) => Object.assign(db.consumos.find((c: any) => c.id === where.id), data)),
      count: jest.fn(async ({ where }: any) => db.consumos.filter((c: any) => c.movimiento_caja_id === where.movimiento_caja_id && c.id !== where.id.not).length),
    },
    caja: {
      findFirst: jest.fn(async ({ where }: any) => db.cajas.find((c: any) => c.estado === where.estado) ?? null),
      findUnique: jest.fn(async () => db.cajas.find((c: any) => c.id === H) ?? db.cajas.find((c: any) => c.estado === 'ABIERTA') ?? null),
    },
    movimientoCaja: {
      create: jest.fn(async ({ data }: any) => {
        const m = { id: nuevoId(), anulado_en: null, ...data };
        db.movs.push(m);
        return { id: m.id };
      }),
      findUnique: jest.fn(async ({ where }: any) => {
        const m = db.movs.find((x: any) => x.id === where.id);
        return m ? { ...m, caja: { estado: db.cajas.find((c: any) => c.id === m.caja_id).estado } } : null;
      }),
      update: jest.fn(async ({ where, data }: any) => Object.assign(db.movs.find((x: any) => x.id === where.id), data)),
    },
  });

  beforeEach(() => {
    iniciar();
    const tx = construirTx();
    const prisma: any = {
      pedido: { findUnique: jest.fn(async ({ where }: any) => (db.pedidos.has(where.id) ? { ...db.pedidos.get(where.id) } : null)) },
      party: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((fn: any) => fn(tx)),
    };
    (bloquearCaja as jest.Mock).mockImplementation(async (_t: any, id: bigint) => db.cajas.find((c: any) => c.id === id) ?? null);
    service = new AjustarPagoService(prisma, { registrar: jest.fn() } as any, new PagoPlanService(), { emitirAdmin: jest.fn() } as any);
  });
  afterEach(() => (bloquearCaja as jest.Mock).mockReset());

  // ---------- siembra (lo que dejan Caja / Pagar ahora) ----------
  const pedidoNuevo = (id: bigint, extra: any = {}) => {
    const p = {
      id, codigo: `CP-${id}`, estado: 'ENTREGADO', canal: 'CAJA', party_id: null, repartidor_party_id: null, pago_estado: 'PENDIENTE',
      pago_metodo: 'EFECTIVO', pago_preferido: 'EFECTIVO', total: 14.5, propina: 0, monto_credito: 0, paga_con: null, cobro_mozo_en: null, ...extra,
    };
    db.pedidos.set(id, p);
    return p;
  };

  /** Cobro completo como lo deja Caja: un renglón por medio, monto = venta (sin propina), propina aparte. */
  const cobrar = (pedidoId: bigint, cajaId: bigint, plan: Array<{ medio: string; monto: number; propina?: number }>, pagaCon?: number) => {
    const p = db.pedidos.get(pedidoId);
    const c: any = { id: nuevoId(), pedido_id: pedidoId, caja_id: cajaId, total: p.total, credito_personal: false, anulado_en: null };
    db.cobros.push(c);
    for (const f of plan) {
      const rec = f.medio === 'EFECTIVO' && pagaCon != null;
      db.pagos.push({
        id: nuevoId(), cobro_id: c.id, medio: f.medio, origen: 'MANUAL', monto: dec(f.monto), propina: dec(f.propina ?? 0),
        recibido: rec ? pagaCon : null, vuelto: rec ? r2(pagaCon! - f.monto - (f.propina ?? 0)) : null,
      });
    }
    Object.assign(p, { pago_estado: 'PAGADO', pago_metodo: plan.length > 1 ? 'MIXTO' : plan[0].medio, pago_preferido: plan[0].medio });
    if (plan.length > 1) db.planes.push(...plan.map((f, i) => ({ pedido_id: pedidoId, orden: i, medio: f.medio, monto: r2(f.monto + (f.propina ?? 0)) })));
    return c;
  };

  const cierreDe = (cajaId: bigint) => {
    const caja = db.cajas.find((c: any) => c.id === cajaId);
    const cliente: any = {
      cobro: {
        findMany: async (a: any) =>
          a.where.anulado_en === null ? db.cobros.filter((c: any) => c.caja_id === cajaId && c.anulado_en == null).map((c: any) => ({ ...c, pagos: db.pagos.filter((g: any) => g.cobro_id === c.id) })) : [],
      },
      movimientoCaja: { findMany: async () => db.movs.filter((m: any) => m.caja_id === cajaId && m.anulado_en == null) },
      liquidacion: { findMany: async () => [] },
      pedido: { findMany: async () => [] },
    };
    return calcularMontosCaja(cliente, caja);
  };

  type Verdad = { ef?: number; yape?: number; plin?: number; tarjeta?: number; transf?: number };
  /** «sistema» (cierre real) vs «verdad física», en efectivo y en cada medio digital. */
  const cuadra = async (cajaId: bigint, v: Verdad) => {
    const m = await cierreDe(cajaId);
    const caja = db.cajas.find((c: any) => c.id === cajaId);
    expect({
      efectivo: r2(m.esperadoEfectivo - caja.apertura),
      yape: m.sistemaYape,
      plin: m.sistemaPlin,
      tarjeta: m.sistemaTarjeta,
      transferencia: m.sistemaTransferencia,
    }).toEqual({ efectivo: v.ef ?? 0, yape: v.yape ?? 0, plin: v.plin ?? 0, tarjeta: v.tarjeta ?? 0, transferencia: v.transf ?? 0 });
    return m;
  };

  const ajustar = (id: bigint, plan: Array<{ medio: string; monto: number }>, pagaCon?: number) =>
    service.ajustar(String(id), { plan, ...(pagaCon != null ? { pagaCon } : {}) }, cajero);

  // ---------- escenarios ----------
  it('1) efectivo con vuelto: paga con 50, total 14.50 -> cajón +14.50 (el vuelto no cuenta)', async () => {
    pedidoNuevo(1n);
    cobrar(1n, A, [{ medio: 'EFECTIVO', monto: 14.5 }], 50);
    await cuadra(A, { ef: 14.5 });
  });

  it('2) Yape: 14.50 por Yape, 0 efectivo', async () => {
    pedidoNuevo(2n, { pago_metodo: 'YAPE', pago_preferido: 'YAPE' });
    cobrar(2n, A, [{ medio: 'YAPE', monto: 14.5 }]);
    await cuadra(A, { yape: 14.5 });
  });

  it('3) mixto Yape 7.50 + efectivo 7.00', async () => {
    pedidoNuevo(3n);
    cobrar(3n, A, [{ medio: 'YAPE', monto: 7.5 }, { medio: 'EFECTIVO', monto: 7 }]);
    await cuadra(A, { yape: 7.5, ef: 7 });
  });

  it('4) cambio efectivo -> Yape con caja abierta', async () => {
    pedidoNuevo(4n);
    cobrar(4n, A, [{ medio: 'EFECTIVO', monto: 14.5 }], 20);
    await cuadra(A, { ef: 14.5 });
    await ajustar(4n, [{ medio: 'YAPE', monto: 14.5 }]);
    await cuadra(A, { yape: 14.5 });
  });

  it('5) CP-W1767: mixto Yape 7.50 + efectivo 7.00 cambiado a efectivo 14.50 (paga con 50), caja abierta', async () => {
    pedidoNuevo(5n);
    cobrar(5n, A, [{ medio: 'YAPE', monto: 7.5 }, { medio: 'EFECTIVO', monto: 7 }]);
    await ajustar(5n, [{ medio: 'EFECTIVO', monto: 14.5 }], 50);
    const m = await cuadra(A, { ef: 14.5 });
    expect(m.sistemaYape).toBe(0);
    const g = db.pagos.find((x: any) => x.medio === 'EFECTIVO');
    expect([Number(g.recibido), Number(g.vuelto)]).toEqual([50, 35.5]);
    expect(db.planes.filter((x: any) => x.pedido_id === 5n)).toHaveLength(0);
  });

  it('6) el mismo cambio con la caja del cobro CERRADA: su cierre no cambia y el efectivo de HOY no se altera', async () => {
    iniciar('CERRADA');
    pedidoNuevo(6n);
    cobrar(6n, A, [{ medio: 'YAPE', monto: 7.5 }, { medio: 'EFECTIVO', monto: 7 }]);
    const cierreA = await cierreDe(A);
    const hoyAntes = await cierreDe(H);
    await ajustar(6n, [{ medio: 'EFECTIVO', monto: 14.5 }], 50);
    expect(await cierreDe(A)).toEqual(cierreA);
    expect(await cierreDe(H)).toMatchObject({ esperadoEfectivo: hoyAntes.esperadoEfectivo, sistemaYape: 0, ingresos: 0, egresos: 0 });
    expect(hoyAntes.esperadoEfectivo).toBe(100);
    // solo queda un INFORMATIVO en hoy
    expect(db.movs.map((m: any) => m.tipo)).toEqual(['INFORMATIVO']);
  });

  describe('crédito del personal', () => {
    const consumo = (pedidoId: bigint, extra: any = {}) => {
      const c = { id: nuevoId(), pedido_id: pedidoId, monto: 6, pagado_en: null, pago_modo: null, pago_medio: null, movimiento_caja_id: null, ...extra };
      db.consumos.push(c);
      return c;
    };
    const pagarAhoraEfectivo = (id: bigint, monto: number) => {
      pedidoNuevo(id, { total: monto, pago_estado: 'PAGADO', pago_metodo: 'EFECTIVO', pago_preferido: null });
      const mov = { id: nuevoId(), caja_id: A, tipo: 'INGRESO', monto, motivo: 'Pago de crédito del personal', anulado_en: null };
      db.movs.push(mov);
      consumo(id, { monto, pagado_en: new Date(), pago_modo: 'CAJA', pago_medio: 'EFECTIVO', movimiento_caja_id: mov.id });
    };

    it('7) «Pagar ahora» en efectivo (ingreso) y luego «Cambiar método» a Yape: efectivo baja, Yape sube, una sola vez', async () => {
      pagarAhoraEfectivo(7n, 6);
      await cuadra(A, { ef: 6 });
      await ajustar(7n, [{ medio: 'YAPE', monto: 6 }]);
      await cuadra(A, { yape: 6 });
    });

    it('7b) «Pagar ahora» en efectivo y luego mixto Yape 4 + efectivo 2: el efectivo cuenta 2, no 8', async () => {
      pagarAhoraEfectivo(71n, 6);
      await ajustar(71n, [{ medio: 'YAPE', monto: 4 }, { medio: 'EFECTIVO', monto: 2 }]);
      await cuadra(A, { yape: 4, ef: 2 });
    });

    it('8) crédito saldado «ahora» con Yape (sin cobro, dato antiguo CP-W1751) cambiado a efectivo 43.12: entra una sola vez', async () => {
      pedidoNuevo(8n, { total: 43.12, pago_estado: 'PAGADO', pago_metodo: 'YAPE', pago_preferido: null });
      consumo(8n, { monto: 43.12, pagado_en: new Date(), pago_modo: 'CAJA', pago_medio: 'YAPE' });
      await ajustar(8n, [{ medio: 'EFECTIVO', monto: 43.12 }], 50);
      await cuadra(A, { ef: 43.12 });
    });

    it('8b) lo mismo pero con el cobro Yape que ya crea «Pagar ahora»: cambia a efectivo y el Yape sale', async () => {
      pedidoNuevo(81n, { total: 43.12, pago_estado: 'PAGADO', pago_metodo: 'YAPE', pago_preferido: null });
      cobrar(81n, A, [{ medio: 'YAPE', monto: 43.12 }]);
      consumo(81n, { monto: 43.12, pagado_en: new Date(), pago_modo: 'CAJA', pago_medio: 'YAPE' });
      await cuadra(A, { yape: 43.12 });
      await ajustar(81n, [{ medio: 'EFECTIVO', monto: 43.12 }]);
      await cuadra(A, { ef: 43.12 });
    });

    it('9) crédito pendiente cambiado a efectivo, y otro a mixto: entran por su medio y el consumo queda saldado', async () => {
      pedidoNuevo(9n, { total: 6, pago_estado: 'PAGADO', pago_metodo: 'CREDITO_PERSONAL', pago_preferido: null });
      consumo(9n);
      pedidoNuevo(91n, { total: 10, pago_estado: 'PAGADO', pago_metodo: 'CREDITO_PERSONAL', pago_preferido: null });
      consumo(91n, { monto: 10 });
      await ajustar(9n, [{ medio: 'EFECTIVO', monto: 6 }], 10);
      await cuadra(A, { ef: 6 });
      await ajustar(91n, [{ medio: 'YAPE', monto: 7 }, { medio: 'EFECTIVO', monto: 3 }]);
      await cuadra(A, { ef: 9, yape: 7 });
      expect(db.consumos.every((c: any) => c.pagado_en)).toBe(true);
    });

    it('15) pedido con descuento del personal (total ya con descuento): pendiente -> Yape entra el total con descuento', async () => {
      pedidoNuevo(15n, { total: 12, pago_estado: 'PAGADO', pago_metodo: 'CREDITO_PERSONAL', pago_preferido: null });
      consumo(15n, { monto: 12 });
      await ajustar(15n, [{ medio: 'YAPE', monto: 12 }]);
      await cuadra(A, { yape: 12 });
    });

    const personalConDelivery = async () => {
      pedidoNuevo(152n, { total: 20, monto_credito: 15, pago_estado: 'PAGADO', pago_metodo: 'EFECTIVO' });
      cobrar(152n, A, [{ medio: 'EFECTIVO', monto: 5 }]);
      consumo(152n, { monto: 15 });
      await ajustar(152n, [{ medio: 'YAPE', monto: 5 }]);
    };

    it('15b) personal + delivery (monto_credito 15 de 20; solo el envío 5 es contado): cambiar el envío a Yape mueve solo esos 5 en el cierre', async () => {
      await personalConDelivery();
      await cuadra(A, { yape: 5 });
    });

    // HUECO: desfase de S/ 15.00 en cuentas del personal (no en el cierre de caja): ajustar-pago.service.ts (~l.203-209, rama
    // `consumo && consumoDeCaja`) salda el consumo pendiente («Pagó al cambiar el método de pago») aunque en caja solo se movió el
    // envío (5); los 15 de crédito no entraron al cierre ni a la planilla y el trabajador deja de deberlos.
    it('15c) personal + delivery: el crédito de 15 debe seguir pendiente tras cambiar el método del envío', async () => {
      await personalConDelivery();
      expect(db.consumos[0].pagado_en).toBeNull();
    });
  });

  it('10) cobro anulado y rehecho: solo cuenta el vigente; y su cambio posterior también', async () => {
    pedidoNuevo(10n);
    const c1 = cobrar(10n, A, [{ medio: 'EFECTIVO', monto: 14.5 }]);
    c1.anulado_en = new Date();
    await cuadra(A, {});
    const c2 = cobrar(10n, A, [{ medio: 'YAPE', monto: 14.5 }]);
    await cuadra(A, { yape: 14.5 });
    await ajustar(10n, [{ medio: 'EFECTIVO', monto: 14.5 }]);
    await cuadra(A, { ef: 14.5 });
    expect(db.pagos.filter((g: any) => g.cobro_id === c1.id)).toHaveLength(1); // el anulado no se toca
    expect(c2.anulado_en).toBeNull();
  });

  it('11) mixto con propina: Yape 8 + efectivo 8 (venta 14.50 + propina 1.50) -> efectivo 16 con propina, ventas 14.50', async () => {
    pedidoNuevo(11n, { propina: 1.5 });
    cobrar(11n, A, [{ medio: 'YAPE', monto: 7.25, propina: 0.75 }, { medio: 'EFECTIVO', monto: 7.25, propina: 0.75 }]);
    await cuadra(A, { yape: 8, ef: 8 });
    await ajustar(11n, [{ medio: 'EFECTIVO', monto: 16 }], 20);
    const m = await cuadra(A, { ef: 16 });
    expect(m.ventasEfectivo).toBe(14.5);
    expect(m.propinasEfectivo).toBe(1.5);
    await ajustar(11n, [{ medio: 'YAPE', monto: 16 }]);
    const m2 = await cuadra(A, { yape: 16 });
    expect(m2.propinasDigitales).toBe(1.5);
  });

  it('12) plan de 3 medios: efectivo 14.50 -> Yape 5 + Plin 4 + efectivo 5.50', async () => {
    pedidoNuevo(12n);
    cobrar(12n, A, [{ medio: 'EFECTIVO', monto: 14.5 }]);
    await ajustar(12n, [{ medio: 'YAPE', monto: 5 }, { medio: 'PLIN', monto: 4 }, { medio: 'EFECTIVO', monto: 5.5 }], 10);
    await cuadra(A, { yape: 5, plin: 4, ef: 5.5 });
    expect(db.planes.filter((x: any) => x.pedido_id === 12n)).toHaveLength(3);
  });

  it('13) cambio dos veces seguidas: efectivo -> Yape -> mixto; nada se duplica', async () => {
    pedidoNuevo(13n);
    cobrar(13n, A, [{ medio: 'EFECTIVO', monto: 14.5 }]);
    await ajustar(13n, [{ medio: 'YAPE', monto: 14.5 }]);
    await cuadra(A, { yape: 14.5 });
    await ajustar(13n, [{ medio: 'TARJETA', monto: 10 }, { medio: 'EFECTIVO', monto: 4.5 }]);
    await cuadra(A, { tarjeta: 10, ef: 4.5 });
    expect(db.pagos.filter((g: any) => db.cobros.find((c: any) => c.id === g.cobro_id).anulado_en == null)).toHaveLength(2);
  });

  it('14) cambio al mismo plan: SIN_CAMBIO y el cierre no se mueve', async () => {
    pedidoNuevo(14n);
    cobrar(14n, A, [{ medio: 'YAPE', monto: 7.5 }, { medio: 'EFECTIVO', monto: 7 }]);
    const antes = await cierreDe(A);
    await expect(ajustar(14n, [{ medio: 'EFECTIVO', monto: 7 }, { medio: 'YAPE', monto: 7.5 }])).rejects.toMatchObject({ response: { codigo: 'SIN_CAMBIO' } });
    expect(await cierreDe(A)).toEqual(antes);
  });
});

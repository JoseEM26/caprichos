jest.mock('../../../comun/socket/eventos.gateway', () => ({
  EventosGateway: class {
    emitirAdmin = jest.fn();
  },
}));

jest.mock('../../stock/producto-controlado', () => ({
  controlaPorSabor: () => false,
  eligeSabores: () => false,
  validarSaboresLinea: jest.fn(),
  descontarVentaProductos: jest.fn(async () => ({ agotados: [], saboresAgotados: [] })),
  devolverCortesiaProductos: jest.fn(async () => 1),
}));

import { CortesiasService } from '../cortesias.service';
import { avisoCumpleanosRepetido } from '../cortesia.tipos';

const AHORA = new Date('2026-12-05T12:00:00-05:00');
const CLIENTE = 9n;
const OTRO = 77n;

/** Pedido de prueba: por defecto de carta con cuenta (cliente_party_id) */
const pedidoCon = (over: Record<string, any> = {}) => ({ id: 1n, canal: 'CARTA', party_id: null, cliente_party_id: CLIENTE, ...over });

/** Cortesía en memoria con los pedidos ya «unidos», como los devolvería Prisma */
const cortesia = (over: Record<string, any> = {}) => ({
  id: 1n,
  motivo: 'CUMPLEANOS',
  anulada_en: null,
  creado_en: new Date('2026-03-10T15:00:00-05:00'),
  pedido: null,
  pedidoReferencia: null,
  pedidoLinea: null,
  ...over,
});

/** Aplica el where del findFirst de cortesías sobre la lista en memoria (motivo, anulada, año de Lima y cliente). */
function filtrar(lista: any[], where: any) {
  const coincidePedido = (p: any, cond: any) =>
    cond.OR.some((o: any) => {
      if (o.cliente_party_id !== undefined && o.cliente_party_id !== null) return p.cliente_party_id === o.cliente_party_id;
      return p.cliente_party_id == null && p.party_id === o.party_id && o.canal.in.includes(p.canal);
    });
  return lista.find((c) => {
    if (c.motivo !== where.motivo) return false;
    if (where.anulada_en === null && c.anulada_en) return false;
    if (c.creado_en < where.creado_en.gte || c.creado_en > where.creado_en.lte) return false;
    return where.OR.some((o: any) => {
      const key = 'pedido' in o ? 'pedido' : 'pedidoReferencia' in o ? 'pedidoReferencia' : 'pedidoLinea';
      const p = key === 'pedidoLinea' ? c.pedidoLinea?.pedido : c[key];
      const cond = key === 'pedidoLinea' ? o.pedidoLinea.pedido : o[key];
      return !!p && coincidePedido(p, cond);
    });
  });
}

function crearDb(cortesias: any[] = [], pedido: any = pedidoCon()) {
  const db: any = {
    pedido: { findUnique: jest.fn(async () => pedido), update: jest.fn(async () => ({})) },
    cortesia: {
      findFirst: jest.fn(async ({ where }: any) => {
        const c = filtrar(cortesias, where);
        return c ? { creado_en: c.creado_en } : null;
      }),
      create: jest.fn(async (args: any) => ({ id: 77n, ...args.data })),
    },
    pedidoLinea: { update: jest.fn(async () => ({})) },
    pedidoPagoPlan: { findMany: jest.fn(async () => []), update: jest.fn(), deleteMany: jest.fn(async () => ({})) },
  };
  db.$transaction = jest.fn(async (cb: any) => cb(db));
  return db;
}

const auditoria = { registrar: jest.fn(async () => undefined) };
const usuario = { partyId: 5n, rol: 'CAJERO' } as any;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('CortesiasService.cumpleanosPreviaDelPedido', () => {
  it('sin cliente ligado al pedido responde yaRecibio false y no consulta cortesías', async () => {
    const db = crearDb([cortesia()], pedidoCon({ canal: 'MOZO', party_id: CLIENTE, cliente_party_id: null }));
    const svc = new CortesiasService(db, auditoria as any);
    await expect(svc.cumpleanosPreviaDelPedido('1', AHORA)).resolves.toEqual({ yaRecibio: false, fecha: null });
    expect(db.cortesia.findFirst).not.toHaveBeenCalled();
  });

  it('mismo año: devuelve el día de Lima de la cortesía de cumpleaños dada a un pedido del cliente', async () => {
    const db = crearDb([cortesia({ pedido: pedidoCon() })]);
    const svc = new CortesiasService(db, auditoria as any);
    await expect(svc.cumpleanosPreviaDelPedido('1', AHORA)).resolves.toEqual({ yaRecibio: true, fecha: '2026-03-10' });
  });

  it('una cortesía anulada no cuenta', async () => {
    const db = crearDb([cortesia({ anulada_en: new Date('2026-03-11T10:00:00-05:00') })]);
    const svc = new CortesiasService(db, auditoria as any);
    await expect(svc.cumpleanosPreviaDelPedido('1', AHORA)).resolves.toEqual({ yaRecibio: false, fecha: null });
  });

  it('otro año no cuenta', async () => {
    const db = crearDb([cortesia({ creado_en: new Date('2025-12-20T15:00:00-05:00') })]);
    const svc = new CortesiasService(db, auditoria as any);
    await expect(svc.cumpleanosPreviaDelPedido('1', AHORA)).resolves.toEqual({ yaRecibio: false, fecha: null });
  });

  it('otro motivo no cuenta', async () => {
    const db = crearDb([cortesia({ motivo: 'PRUEBA' })]);
    const svc = new CortesiasService(db, auditoria as any);
    await expect(svc.cumpleanosPreviaDelPedido('1', AHORA)).resolves.toEqual({ yaRecibio: false, fecha: null });
  });

  it('una cortesía dada a otro cliente no cuenta', async () => {
    const db = crearDb([cortesia({ pedido: pedidoCon({ cliente_party_id: OTRO }) })]);
    const svc = new CortesiasService(db, auditoria as any);
    await expect(svc.cumpleanosPreviaDelPedido('1', AHORA)).resolves.toEqual({ yaRecibio: false, fecha: null });
  });

  it('cuenta la cortesía dada por pedido de referencia o por línea de pedido del cliente', async () => {
    const porRef = crearDb([cortesia({ pedidoReferencia: pedidoCon({ id: 3n }) })]);
    await expect(new CortesiasService(porRef, auditoria as any).cumpleanosPreviaDelPedido('1', AHORA)).resolves.toMatchObject({ yaRecibio: true });
    const porLinea = crearDb([cortesia({ pedidoLinea: { pedido: pedidoCon({ id: 4n }) } })]);
    await expect(new CortesiasService(porLinea, auditoria as any).cumpleanosPreviaDelPedido('1', AHORA)).resolves.toMatchObject({ yaRecibio: true });
  });

  it('pedido de carta sin cliente_party_id cuenta al party del pedido; pedido de mozo no', async () => {
    const carta = crearDb([cortesia({ pedido: pedidoCon({ cliente_party_id: null, party_id: CLIENTE, canal: 'CARTA' }) })]);
    await expect(new CortesiasService(carta, auditoria as any).cumpleanosPreviaDelPedido('1', AHORA)).resolves.toMatchObject({ yaRecibio: true });
    const mozo = crearDb([cortesia({ pedido: pedidoCon({ cliente_party_id: null, party_id: CLIENTE, canal: 'MOZO' }) })]);
    await expect(new CortesiasService(mozo, auditoria as any).cumpleanosPreviaDelPedido('1', AHORA)).resolves.toMatchObject({ yaRecibio: false });
  });
});

describe('aviso de cumpleaños repetido al dar la cortesía', () => {
  const pedidoBase = () => ({
    id: 1n,
    codigo: 'CP-1',
    estado: 'PENDIENTE',
    pago_estado: 'PENDIENTE',
    canal: 'CARTA',
    party_id: null,
    cliente_party_id: CLIENTE,
    cobros: [],
    comprobante: [],
    descuento: 0,
    monto_credito: 0,
    adelanto_total: 0,
    cobro_mozo_en: null,
    envio: 0,
    propina: 0,
    puntos_canjeados: 0,
    subtotal: 20,
    total: 20,
    lineas: [{ id: 100n, nombre: 'Frappe', es_cortesia: false, linea_combo_id: null, oferta_id: null, producto_id: 10n, precio_unit: 20, cantidad: 1, subtotal: 20 }],
  });

  it('darEnLinea con cumpleaños ya dado este año: avisa, lo deja pasar y audita repetidaEnAnio', async () => {
    const db = crearDb([cortesia({ pedido: pedidoCon() })], pedidoBase());
    const svc = new CortesiasService(db, auditoria as any);
    const r = await svc.darEnLinea('1', '100', { motivo: 'CUMPLEANOS' }, usuario);
    expect(r.aviso).toBe('Ya recibió su cortesía de cumpleaños este año, el 10/03');
    expect(db.cortesia.create).toHaveBeenCalled();
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ accion: 'DAR_EN_PEDIDO', despues: expect.objectContaining({ repetidaEnAnio: true }) }),
      expect.anything(),
    );
  });

  it('darEnLinea sin cumpleaños previo: sin aviso ni marca en la auditoría', async () => {
    const db = crearDb([], pedidoBase());
    const svc = new CortesiasService(db, auditoria as any);
    const r = await svc.darEnLinea('1', '100', { motivo: 'CUMPLEANOS' }, usuario);
    expect(r.aviso).toBeNull();
    const despues = (auditoria.registrar as jest.Mock).mock.calls[0][0].despues;
    expect(despues).not.toHaveProperty('repetidaEnAnio');
  });
});

describe('avisoCumpleanosRepetido', () => {
  it('muestra el día y mes de la cortesía anterior', () => {
    expect(avisoCumpleanosRepetido('2026-03-10')).toBe('Ya recibió su cortesía de cumpleaños este año, el 10/03');
  });
});

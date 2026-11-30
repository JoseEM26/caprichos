/**
 * Consumo de insumos por receta de las líneas de REGALO (es_regalo = true, precio 0). Un regalo cuesta producto:
 * descuenta insumos igual que una línea normal, y al anular con DEVOLVER vuelve a Cocina. La línea «marca» del
 * paquete (producto normal con oferta_id) descuenta por su cuenta: nunca se cuenta doble con el regalo.
 */
jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
jest.mock('./stock-cocina', () => {
  const real = jest.requireActual('./stock-cocina');
  return {
    ...real,
    lugarCocina: jest.fn(async () => ({ id: 5n })),
    moverInsumo: jest.fn(async () => ({ antes: 100, despues: 90 })),
    registrarPendiente: jest.fn(async () => undefined),
    reducirPendientes: jest.fn(async () => undefined),
  };
});

import { ConsumoRecetaService } from './consumo-receta.service';
import * as cocina from './stock-cocina';

const PRODUCTO = 7n; // dona: 2 g de harina por unidad
const HARINA = 90n;
const PEDIDO = 10n;

const LINEA_MARCA = { id: 1n, producto_id: PRODUCTO, tamano: null, sabor: null, cantidad: 6, listas: 6, despachadas: 0, area_id: null, es_regalo: false, opcionesElegidas: [], sabores: [] };
const LINEA_REGALO = { id: 2n, producto_id: PRODUCTO, tamano: null, sabor: null, cantidad: 1, listas: 1, despachadas: 0, area_id: null, es_regalo: true, opcionesElegidas: [], sabores: [] };

/** Prisma falso: pedido y líneas fijas; consumo y movimientos según el escenario. */
function prismaFalso(opts: { estado?: string; consumo?: Array<{ pedido_linea_id: bigint; unidades: number }>; movimientosPrevios?: any[] }) {
  const consumoPorLinea = new Map((opts.consumo ?? []).map((c) => [c.pedido_linea_id.toString(), c.unidades]));
  const lineas = [LINEA_MARCA, LINEA_REGALO];
  const porId = (id: bigint) => lineas.find((l) => l.id === id);
  const movimientos = opts.movimientosPrevios ?? [];
  const tx: any = {
    $queryRaw: jest.fn(async () => []),
    pedidoLinea: { findUnique: jest.fn(async ({ where }: any) => porId(where.id) ?? null) },
    pedido: { findUnique: jest.fn(async () => ({ id: PEDIDO, estado: opts.estado ?? 'PAGADO' })) },
    consumoLinea: {
      findUnique: jest.fn(async ({ where }: any) => {
        const u = consumoPorLinea.get(where.pedido_linea_id.toString());
        return u === undefined ? null : { pedido_linea_id: where.pedido_linea_id, unidades: u };
      }),
      upsert: jest.fn(async () => undefined),
    },
    movimientoStock: {
      findMany: jest.fn(async ({ where }: any) => movimientos.filter((m) => m.pedido_linea_id === where.pedido_linea_id)),
    },
  };
  const prisma: any = {
    parametro: { findUnique: jest.fn(async () => ({ valor: 'si' })) },
    pedido: { findUnique: jest.fn(async () => ({ id: PEDIDO, estado: opts.estado ?? 'PAGADO' })) },
    pedidoLinea: { findMany: jest.fn(async () => lineas) },
    consumoLinea: {
      findMany: jest.fn(async () => [...consumoPorLinea].map(([k, u]) => ({ pedido_linea_id: BigInt(k), unidades: u }))),
      findFirst: jest.fn(async () => (consumoPorLinea.size > 0 ? { pedido_linea_id: 1n } : null)),
    },
    movimientoStock: { findFirst: jest.fn(async () => null) },
    receta: {
      findMany: jest.fn(async () => [
        { producto_id: PRODUCTO, es_produccion: false, tamano_valor_id: null, lineas: [{ cantidad: 2, insumo_id: HARINA, insumo: { id: HARINA, nombre: 'Harina', factor_receta: 1, merma_pct: 0, unidad_almacen: 'g' } }] },
      ]),
    },
    productoTamano: { findMany: jest.fn(async () => []) },
    sabor: { findMany: jest.fn(async () => []) },
    ajusteOpcion: { findMany: jest.fn(async () => []) },
    insumo: { findMany: jest.fn(async () => []) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  return prisma;
}

const auditoria: any = { registrar: jest.fn(async () => undefined) };
const consumidoPorLinea = (linea: bigint) =>
  (cocina.moverInsumo as jest.Mock).mock.calls.filter(([, m]) => m.lineaId === linea).map(([, m]) => m.delta);

beforeEach(() => jest.clearAllMocks());

describe('Línea de regalo en el consumo por receta', () => {
  it('el regalo (precio 0) descuenta insumos igual que la línea marca, cada una por su cuenta', async () => {
    const prisma = prismaFalso({});
    await new ConsumoRecetaService(prisma, auditoria).reconciliarPedido(PEDIDO, 1n);
    // marca: 6 unidades × 2 g; regalo: 1 unidad × 2 g. Una sola vez por línea, sin doble conteo
    expect(consumidoPorLinea(LINEA_MARCA.id)).toEqual([-12]);
    expect(consumidoPorLinea(LINEA_REGALO.id)).toEqual([-2]);
    expect((cocina.moverInsumo as jest.Mock).mock.calls).toHaveLength(2);
  });

  it('anular con DEVOLVER («nunca se preparó») devuelve también los insumos de la línea de regalo', async () => {
    const movimientosPrevios = [
      { pedido_linea_id: LINEA_MARCA.id, insumo_id: HARINA, lugar_id: 5n, cantidad: -12, tipo: 'CONSUMO_RECETA' },
      { pedido_linea_id: LINEA_REGALO.id, insumo_id: HARINA, lugar_id: 5n, cantidad: -2, tipo: 'CONSUMO_RECETA' },
    ];
    const prisma = prismaFalso({
      estado: 'ANULADO',
      consumo: [{ pedido_linea_id: LINEA_MARCA.id, unidades: 6 }, { pedido_linea_id: LINEA_REGALO.id, unidades: 1 }],
      movimientosPrevios,
    });
    await new ConsumoRecetaService(prisma, auditoria).decidirAnulacion(PEDIDO, 'DEVOLVER', 'x', 1n);
    expect(consumidoPorLinea(LINEA_MARCA.id)).toEqual([12]);
    expect(consumidoPorLinea(LINEA_REGALO.id)).toEqual([2]);
  });

  it('anular con MERMA no devuelve nada, ni al regalo ni a la marca', async () => {
    const prisma = prismaFalso({ estado: 'ANULADO', consumo: [{ pedido_linea_id: LINEA_REGALO.id, unidades: 1 }] });
    await new ConsumoRecetaService(prisma, auditoria).decidirAnulacion(PEDIDO, 'MERMA', 'se preparó', 1n);
    expect((cocina.moverInsumo as jest.Mock).mock.calls).toHaveLength(0);
  });
});

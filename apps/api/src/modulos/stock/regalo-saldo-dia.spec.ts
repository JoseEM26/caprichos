/**
 * Saldo del día con una línea de regalo: el regalo descuenta del saldo como una venta, y la línea marca del paquete
 * («1 media docena») se suma en el mismo descuento sin contarse dos veces.
 */
import { descontarVentaProductos, quedanProductos } from './producto-controlado';

const HOY = '2026-11-05';
const AHORA = new Date('2026-11-05T15:00:00Z');
const DONA = 1n;
const LUGAR = 7n;

/** Base falsa mínima con un solo producto controlado y su saldo de Cocina. */
function fakeDb(saldoInicial: number) {
  const st = { stock: [{ id: 9n, producto_id: DONA, lugar_id: LUGAR, cantidad: saldoInicial }], movimientos: [] as any[] };
  const coincide = (f: any, where: any) =>
    Object.entries(where ?? {}).every(([k, v]: [string, any]) => {
      if (v && typeof v === 'object' && 'gte' in v) return Number(f[k]) >= Number(v.gte);
      if (v && typeof v === 'object' && 'in' in v) return v.in.some((x: any) => x === f[k]);
      if (v && typeof v === 'object' && 'not' in v) return f[k] !== null && f[k] !== undefined;
      return f[k] === v;
    });
  return {
    st,
    producto: {
      findMany: jest.fn(async () => [{ id: DONA, nombre: 'Dona', controla_stock: true, sabores: [], ofertasAlcance: [] }]),
      findUnique: jest.fn(async () => ({ id: DONA, nombre: 'Dona', controla_stock: true, agotado_hasta: null })),
      update: jest.fn(async () => ({})),
    },
    lugarStock: { findFirst: jest.fn(async () => ({ id: LUGAR })) },
    stock: {
      findFirst: jest.fn(async ({ where }: any) => st.stock.find((f) => coincide(f, where)) ?? null),
      findMany: jest.fn(async ({ where }: any) => st.stock.filter((f) => coincide(f, where))),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const filas = st.stock.filter((f) => coincide(f, where));
        for (const f of filas) f.cantidad = Number(f.cantidad) - Number(data.cantidad.decrement);
        return { count: filas.length };
      }),
      update: jest.fn(async () => ({})),
      create: jest.fn(async ({ data }: any) => data),
    },
    conteoApertura: {
      findFirst: jest.fn(async () => ({ cantidad: 20 })),
      findMany: jest.fn(async () => [{ producto_id: DONA, cantidad: 20 }]),
    },
    movimientoStock: {
      create: jest.fn(async ({ data }: any) => {
        st.movimientos.push(data);
        return data;
      }),
    },
    agotado: { create: jest.fn(async () => ({})), updateMany: jest.fn(async () => ({ count: 0 })) },
  } as any;
}

const saldo = (db: any) => db.st.stock.reduce((a: number, f: any) => a + Number(f.cantidad), 0);

describe('Saldo del día con regalo', () => {
  it('la línea marca (6) y la línea de regalo (1) descuentan del saldo en un solo movimiento de 7', async () => {
    const db = fakeDb(10);
    const marca = { productoId: DONA, cantidad: 6, areaId: null };
    const regalo = { productoId: DONA, cantidad: 1, areaId: null };
    await descontarVentaProductos(db, 100n, [marca, regalo], 1n, AHORA);
    expect(saldo(db)).toBe(3);
    expect(db.st.movimientos).toHaveLength(1);
    expect(Number(db.st.movimientos[0].cantidad)).toBe(7);
  });

  it('sin saldo para el regalo: 409 STOCK_INSUFICIENTE, el saldo no cambia y no queda movimiento', async () => {
    const db = fakeDb(6);
    const marca = { productoId: DONA, cantidad: 6, areaId: null };
    const regalo = { productoId: DONA, cantidad: 1, areaId: null };
    const err = await descontarVentaProductos(db, 100n, [marca, regalo], 1n, AHORA).catch((e) => e);
    expect(err.getResponse()).toMatchObject({ codigo: 'STOCK_INSUFICIENTE', quedan: 6 });
    expect(saldo(db)).toBe(6);
    expect(db.st.movimientos).toHaveLength(0);
  });

  it('lo que queda en la carta («Quedan N») baja con el regalo', async () => {
    const db = fakeDb(10);
    await descontarVentaProductos(db, 100n, [{ productoId: DONA, cantidad: 6, areaId: null }, { productoId: DONA, cantidad: 1, areaId: null }], 1n, AHORA);
    const quedan = await quedanProductos(db, [DONA]);
    expect(quedan.get(DONA.toString())).toBe(3);
  });
});

import { ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ajustarVentaProductos, controlaPorSabor, descontarVentaProductos, eligeSabores, fijarAperturaProducto, saborVista } from './producto-controlado';

const CROISSANT = 14n;
const LUGAR = 7n;
const CACAO = 1n;
const JAMON = 2n;
const POLLO = 3n;
const AHORA = new Date('2026-12-11T15:00:00Z');

/** Croissant con 3 sabores y «Stock compartido entre sabores»: solo existe el saldo general (tabla stock). */
function fakeDb(saldo: number, movimientosPrevios: any[] = []) {
  const st = { saldo, movimientos: [...movimientosPrevios] as any[], conteos: [] as any[], agotado: null as Date | null };
  const db: any = {
    st,
    producto: {
      findMany: jest.fn(async ({ where }: any) =>
        where.stock_compartido_sabores
          ? [{ id: CROISSANT }]
          : [{ id: CROISSANT, nombre: 'Croissant', stock_compartido_sabores: true, sabores: [{ id: CACAO }, { id: JAMON }, { id: POLLO }], ofertasAlcance: [] }],
      ),
      findUnique: jest.fn(async () => ({ agotado_hasta: st.agotado, agotado_origen: null })),
      update: jest.fn(async ({ data }: any) => { st.agotado = data.agotado_hasta; }),
    },
    lugarStock: { findFirst: jest.fn(async () => ({ id: LUGAR })) },
    stock: {
      findFirst: jest.fn(async () => ({ id: 1n, lugar_id: LUGAR, cantidad: st.saldo })),
      findMany: jest.fn(async () => [{ cantidad: st.saldo }]),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (where.cantidad?.gte !== undefined && st.saldo < Number(where.cantidad.gte)) return { count: 0 };
        st.saldo -= Number(data.cantidad.decrement);
        return { count: 1 };
      }),
      update: jest.fn(async ({ data }: any) => { st.saldo += Number(data.cantidad.increment); }),
      create: jest.fn(),
    },
    stockSabor: { updateMany: jest.fn(), upsert: jest.fn() },
    movimientoStock: {
      create: jest.fn(async ({ data }: any) => { st.movimientos.push({ id: BigInt(st.movimientos.length + 1), ...data }); }),
      findMany: jest.fn(async () => st.movimientos.filter((m) => m.tipo === 'VENTA' && m.sabor_id == null)),
    },
    agotado: { create: jest.fn(), updateMany: jest.fn() },
    conteoApertura: {
      findFirst: jest.fn(async () => null),
      create: jest.fn(async ({ data }: any) => { st.conteos.push(data); }),
    },
  };
  return db;
}

const sabores = (n: [bigint, number][]) => n.map(([saborId, cantidad]) => ({ saborId, nombre: `S${saborId}`, cantidad }));

describe('stock compartido entre sabores', () => {
  it('controlaPorSabor: false con el interruptor; true sin él; eligeSabores no cambia', () => {
    const base = { controla_stock: true, sabores: [{ activo: true }] };
    expect(controlaPorSabor(base)).toBe(true);
    expect(controlaPorSabor({ ...base, stock_compartido_sabores: false })).toBe(true);
    expect(controlaPorSabor({ ...base, stock_compartido_sabores: true })).toBe(false);
    expect(eligeSabores({ ...base, stock_compartido_sabores: true })).toBe(true);
  });

  it('una venta de 3 sabores descuenta la suma del saldo general y no toca stock_sabor', async () => {
    const db = fakeDb(10);
    const r = await descontarVentaProductos(db, 5n, [{ productoId: CROISSANT, cantidad: 7, sabores: sabores([[CACAO, 4], [JAMON, 2], [POLLO, 1]]) }], 1n, AHORA);
    expect(db.st.saldo).toBe(3);
    expect(db.stockSabor.updateMany).not.toHaveBeenCalled();
    expect(db.st.movimientos).toHaveLength(1);
    expect(db.st.movimientos[0].sabor_id).toBeUndefined();
    expect(r.saboresAgotados).toEqual([]);
  });

  it('al llegar a 0 el producto queda agotado (todos los sabores a la vez); si no alcanza responde 409', async () => {
    const db = fakeDb(10);
    const r = await descontarVentaProductos(db, 5n, [{ productoId: CROISSANT, cantidad: 10, sabores: sabores([[CACAO, 10]]) }], 1n, AHORA);
    expect(db.st.saldo).toBe(0);
    expect(r.agotados).toEqual([CROISSANT]);
    await expect(descontarVentaProductos(db, 6n, [{ productoId: CROISSANT, cantidad: 1, sabores: sabores([[JAMON, 1]]) }], 1n, AHORA)).rejects.toBeInstanceOf(ConflictException);
    // la carta ve los 3 sabores agotados con un solo Quedan 0
    const p = { controla_stock: true, stock_compartido_sabores: true };
    for (const id of [CACAO, JAMON, POLLO]) {
      const v = saborVista(p, { id, nombre: 'x', activo: true, agotado_hasta: null }, undefined, 0);
      expect(v.disponible).toBe(false);
      expect(v.quedan).toBeNull();
    }
    expect(saborVista(p, { id: CACAO, nombre: 'x', activo: true, agotado_hasta: null }, undefined, 4).disponible).toBe(true);
  });

  it('editar el pedido (quitar 3 de cacao, agregar 1 de jamón) devuelve y descuenta contra el saldo general', async () => {
    const venta = { id: 1n, tipo: 'VENTA', producto_id: CROISSANT, sabor_id: null, lugar_id: LUGAR, cantidad: new Prisma.Decimal(3), pedido_id: 5n };
    const db = fakeDb(2, [venta]);
    await ajustarVentaProductos(db, 5n, sabores([[CACAO, 3]]).map((s) => ({ productoId: CROISSANT, cantidad: 3, sabores: [s] })), [{ productoId: CROISSANT, cantidad: 1, sabores: sabores([[JAMON, 1]]) }], 1n, AHORA);
    expect(db.st.saldo).toBe(4); // 2 + 3 devueltos - 1 vendido
    expect(db.st.movimientos.some((m: any) => m.tipo === 'ANULACION' && m.sabor_id == null)).toBe(true);
    expect(db.stockSabor.upsert).not.toHaveBeenCalled();
  });

  it('la apertura del día guarda UNA fila de conteo sin sabor', async () => {
    const db = fakeDb(0);
    await fijarAperturaProducto(db, CROISSANT, 12, null, 1n, AHORA, '2026-12-11');
    expect(db.st.conteos).toHaveLength(1);
    expect(db.st.conteos[0].sabor_id).toBeNull();
    expect(db.st.saldo).toBe(12);
  });
});

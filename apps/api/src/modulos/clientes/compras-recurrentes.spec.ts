import { ComprasRecurrentesService } from './compras-recurrentes.service';

function armar(grupos: any[], productos: any[], pedidos: any[] = []) {
  const prisma: any = {
    pedidoLinea: { groupBy: jest.fn().mockResolvedValue(grupos) },
    producto: { findMany: jest.fn().mockResolvedValue(productos) },
    pedido: { findMany: jest.fn().mockResolvedValue(pedidos) },
  };
  return { prisma, svc: new ComprasRecurrentesService(prisma) };
}

describe('ComprasRecurrentesService', () => {
  it('devuelve los más pedidos con su nombre y descarta los ocultos', async () => {
    const { svc, prisma } = armar(
      [{ producto_id: 1n, _count: { _all: 6 } }, { producto_id: 2n, _count: { _all: 4 } }, { producto_id: 3n, _count: { _all: 3 } }],
      [{ id: 1n, nombre: 'Frappe Mocha' }, { id: 3n, nombre: 'Cheesecake' }],
    );
    const r = await svc.deCliente(10n);
    expect(r).toEqual([{ productoId: '1', nombre: 'Frappe Mocha', veces: 6 }, { productoId: '3', nombre: 'Cheesecake', veces: 3 }]);
    const w = prisma.pedidoLinea.groupBy.mock.calls[0][0];
    expect(w.where).toMatchObject({ es_cortesia: false, es_regalo: false, linea_combo_id: null });
    expect(w.having).toEqual({ producto_id: { _count: { gte: 2 } } });
  });

  it('sin historial no consulta productos', async () => {
    const { svc, prisma } = armar([], []);
    expect(await svc.deCliente(10n)).toEqual([]);
    expect(prisma.producto.findMany).not.toHaveBeenCalled();
  });

  it('respeta el máximo', async () => {
    const { svc } = armar(
      [1n, 2n, 3n, 4n].map((id) => ({ producto_id: id, _count: { _all: 5 } })),
      [1n, 2n, 3n, 4n].map((id) => ({ id, nombre: `P${id}` })),
    );
    expect(await svc.deCliente(10n, 3)).toHaveLength(3);
  });

  describe('preferenciasDe', () => {
    it('más pedidos (90 días, mínimo 1 vez), últimos pedidos con resumen y última compra', async () => {
      const { svc, prisma } = armar(
        [{ producto_id: 1n, _count: { _all: 1 } }],
        [{ id: 1n, nombre: 'Frappe Mocha' }],
        [
          { id: 9n, creado_en: new Date('2026-12-10T15:00:00Z'), total: '34.50', lineas: [{ nombre: 'Frappe Mocha', cantidad: 2 }, { nombre: 'Cheesecake', cantidad: 1 }] },
          { id: 8n, creado_en: new Date('2026-12-01T15:00:00Z'), total: '10', lineas: [] },
        ],
      );
      const r = await svc.preferenciasDe(10n);
      const w = prisma.pedidoLinea.groupBy.mock.calls[0][0];
      expect(w.having).toEqual({ producto_id: { _count: { gte: 1 } } });
      expect(w.where.pedido.creado_en.gte).toBeInstanceOf(Date);
      expect(w.where.pedido.OR[0]).toEqual({ cliente_party_id: 10n });
      expect(r.masPedidos).toEqual([{ productoId: '1', nombre: 'Frappe Mocha', veces: 1 }]);
      expect(r.ultimosPedidos[0]).toEqual({ id: '9', fecha: '2026-12-10T15:00:00.000Z', total: 34.5, resumen: '2 × Frappe Mocha, Cheesecake' });
      expect(r.ultimaCompra).toBe('2026-12-10T15:00:00.000Z');
      expect(prisma.pedido.findMany.mock.calls[0][0].take).toBe(3);
    });

    it('sin historial: todo vacío y ultimaCompra null', async () => {
      const { svc } = armar([], []);
      expect(await svc.preferenciasDe(10n)).toEqual({ masPedidos: [], ultimosPedidos: [], ultimaCompra: null });
    });
  });
});

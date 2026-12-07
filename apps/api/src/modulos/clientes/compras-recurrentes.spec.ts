import { ComprasRecurrentesService } from './compras-recurrentes.service';

function armar(grupos: any[], productos: any[]) {
  const prisma: any = {
    pedidoLinea: { groupBy: jest.fn().mockResolvedValue(grupos) },
    producto: { findMany: jest.fn().mockResolvedValue(productos) },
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
});

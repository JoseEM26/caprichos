import { lineasDeRequisitosOpcion } from './opcion-requiere';

describe('lineasDeRequisitosOpcion en reversa (devolver stock)', () => {
  const db: any = {
    producto: {
      findMany: jest.fn(async () => [{ id: 10n, nombre: 'Dona', controla_stock: true, sabores: [{ id: 1n, nombre: 'Fresa' }, { id: 2n, nombre: 'Oreo' }], ofertasAlcance: [] }]),
    },
    stockSabor: { findMany: jest.fn(async () => [{ sabor_id: 1n, cantidad: 0 }, { sabor_id: 2n, cantidad: 0 }]) },
    sabor: { findUnique: jest.fn() },
  };

  it('sin saldo actual la venta normal falla con 409', async () => {
    await expect(lineasDeRequisitosOpcion(db, [{ productoId: '10', saborId: '1', cantidad: 1 }])).rejects.toMatchObject({ response: { codigo: 'STOCK_INSUFICIENTE' } });
    await expect(lineasDeRequisitosOpcion(db, [{ productoId: '10', saborId: null, cantidad: 2 }])).rejects.toMatchObject({ response: { codigo: 'STOCK_INSUFICIENTE' } });
  });

  it('en reversa devuelve igual el requisito con sabor y el sin sabor, sin mirar el saldo', async () => {
    const conSabor = await lineasDeRequisitosOpcion(db, [{ productoId: '10', saborId: '1', cantidad: 1 }], { reversa: true });
    expect(conSabor[0]).toMatchObject({ productoId: 10n, cantidad: 1, sabores: [{ saborId: 1n, cantidad: 1 }] });
    const sinSabor = await lineasDeRequisitosOpcion(db, [{ productoId: '10', saborId: null, cantidad: 2 }], { reversa: true });
    expect(sinSabor[0]).toMatchObject({ productoId: 10n, cantidad: 2, sabores: [{ saborId: 1n, cantidad: 2 }] });
  });
});

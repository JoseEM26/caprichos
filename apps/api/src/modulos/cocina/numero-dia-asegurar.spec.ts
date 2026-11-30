import { asegurarNumeroDia } from './numero-dia';

const montar = (pedido: any, contador = 105) => {
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ ultimo: contador }]),
    pedido: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  const prisma: any = {
    pedido: { findUnique: jest.fn().mockResolvedValue(pedido) },
    $transaction: jest.fn((fn: any) => fn(tx)),
  };
  return { prisma, tx };
};

describe('asegurarNumeroDia', () => {
  it('da número a un pedido entregado que nunca pasó por cocina, con el día de su creación', async () => {
    const { prisma, tx } = montar({ numero_dia: null, estado: 'ENTREGADO', creado_en: new Date('2026-11-30T03:36:00Z') });
    await expect(asegurarNumeroDia(prisma, 1659n)).resolves.toBe(105);
    expect(tx.pedido.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 1659n, numero_dia: null } }));
    // 03:36 UTC del 30/11 es el 29/11 en Lima
    expect(String(tx.$queryRaw.mock.calls[0][1])).toBe('2026-11-29');
  });

  it('no toca a quien ya tiene número', async () => {
    const { prisma } = montar({ numero_dia: 7, estado: 'ENTREGADO', creado_en: new Date() });
    await expect(asegurarNumeroDia(prisma, 1n)).resolves.toBeNull();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each(['ANULADO', 'COLA', 'PROGRAMADO', 'RECHAZADO'])('no numera un pedido en estado %s', async (estado) => {
    const { prisma } = montar({ numero_dia: null, estado, creado_en: new Date() });
    await expect(asegurarNumeroDia(prisma, 1n)).resolves.toBeNull();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('si otra transacción le dio número a la vez, devuelve null sin error', async () => {
    const { prisma, tx } = montar({ numero_dia: null, estado: 'LISTO', creado_en: new Date() });
    tx.pedido.updateMany.mockResolvedValue({ count: 0 });
    await expect(asegurarNumeroDia(prisma, 1n)).resolves.toBeNull();
  });
});

jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));

import { RepartosService } from './repartos.service';

const admin: any = { partyId: 1n, rol: 'ADMIN', debeCambiar: false };

function crear(pedido: any) {
  const prisma: any = {
    pedido: { findUnique: jest.fn().mockResolvedValue({ id: 5n, codigo: 'CP-5', repartidor_party_id: 9n, anulado_en: null, ...pedido }), update: jest.fn() },
    parametro: { findMany: jest.fn().mockResolvedValue([]) },
    incidenteEntrega: { count: jest.fn().mockResolvedValue(0), create: jest.fn() },
    userAccount: { findUnique: jest.fn() },
  };
  const servicio = new RepartosService(prisma, { registrar: jest.fn() } as any, {} as any, { emitirAdmin: jest.fn() } as any, {} as any);
  return { servicio, prisma };
}

describe('Repartos: estados válidos', () => {
  it.each([['ENTREGADO'], ['ANULADO'], ['COLA']])('reportarFalla rechaza un pedido %s (no reabre ni borra la deuda)', async (estado) => {
    const { servicio, prisma } = crear({ estado });
    await expect(servicio.reportarFalla('5', { motivo: 'DIRECCION_INCORRECTA', contactos: [] } as any, admin)).rejects.toMatchObject({ response: { codigo: 'ESTADO_INVALIDO' } });
    expect(prisma.incidenteEntrega.create).not.toHaveBeenCalled();
    expect(prisma.pedido.update).not.toHaveBeenCalled();
  });

  it('liberar rechaza un anulado y uno que aún no está listo', async () => {
    const anulado = crear({ estado: 'ANULADO', anulado_en: new Date() });
    await expect(anulado.servicio.liberarPedido('5', {} as any, admin)).rejects.toMatchObject({ response: { codigo: 'ESTADO_INVALIDO' } });
    const preparando = crear({ estado: 'PREPARANDO' });
    await expect(preparando.servicio.liberarPedido('5', {} as any, admin)).rejects.toMatchObject({ response: { codigo: 'ESTADO_INVALIDO' } });
    expect(anulado.prisma.pedido.update).not.toHaveBeenCalled();
  });

  it('un mozo con APOYO_DELIVERY extra queda acotado a sus pedidos al salir', async () => {
    const { servicio } = crear({ estado: 'LISTO', repartidor_party_id: 99n });
    const apoyo: any = { partyId: 9n, rol: 'MOZO', roles: ['MOZO', 'APOYO_DELIVERY'], debeCambiar: false };
    await expect(servicio.salir('5', apoyo)).rejects.toMatchObject({ response: { codigo: 'NO_ASIGNADO' } });
  });
});

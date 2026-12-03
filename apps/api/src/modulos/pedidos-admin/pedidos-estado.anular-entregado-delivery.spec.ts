jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
jest.mock('../salon/salon.service', () => ({ SalonService: class {} }));
import { PedidosEstadoService } from './pedidos-estado.service';

const usuario = (rol: string, roles?: string[]) => ({ partyId: 10n, rol, roles, debeCambiar: false }) as any;

/** Delivery ENTREGADO, efectivo contra entrega sin liquidar ni cobro: anularlo borraría la deuda del repartidor. */
describe('anular un delivery entregado sin liquidar', () => {
  const pedido = { id: 20n, codigo: 'CP-W020', modalidad: 'DELIVERY', estado: 'ENTREGADO', repartidor_party_id: 10n, pago_estado: 'PENDIENTE', pago_metodo: 'EFECTIVO', total: 30 };
  const montar = () => {
    const prisma: any = {
      cobroVerificacion: { updateMany: jest.fn() },
      pedido: { findUnique: jest.fn().mockResolvedValue(pedido), update: jest.fn().mockResolvedValue({ ...pedido, estado: 'ANULADO' }), count: jest.fn().mockResolvedValue(0) },
      cobro: { findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
      rolPermiso: { findFirst: jest.fn().mockResolvedValue({ id: 1n }) },
      notificacion: { create: jest.fn().mockResolvedValue({ id: 1n, titulo: 'x' }) },
      pedidoEstadoHistorial: { create: jest.fn() },
      comandaArea: { findMany: jest.fn().mockResolvedValue([]) },
      rutaReparto: { findFirst: jest.fn().mockResolvedValue(null), update: jest.fn(), delete: jest.fn() },
    };
    const auditoria: any = { registrar: jest.fn().mockResolvedValue(undefined) };
    return { prisma, auditoria, service: new PedidosEstadoService(prisma, {} as any, auditoria, { emitirAdmin: jest.fn() } as any) };
  };

  it.each([['REPARTIDOR'], ['MOZO'], ['COCINA'], ['APOYO_DELIVERY']])('%s no puede: 403 «pide a Caja» y no toca el pedido', async (rol) => {
    const { prisma, service } = montar();
    await expect(service.cambiarEstado(20n, { estado: 'ANULADO', motivo: 'Cliente no recibió' }, usuario(rol))).rejects.toMatchObject({
      response: { codigo: 'ANULAR_ENTREGADO_SOLO_CAJA' },
    });
    expect(prisma.pedido.update).not.toHaveBeenCalled();
  });

  it('un mozo con APOYO_DELIVERY extra tampoco', async () => {
    const { service } = montar();
    await expect(service.cambiarEstado(20n, { estado: 'ANULADO', motivo: 'Cliente no recibió' }, usuario('MOZO', ['MOZO', 'APOYO_DELIVERY']))).rejects.toMatchObject({
      response: { codigo: 'ANULAR_ENTREGADO_SOLO_CAJA' },
    });
  });

  it('Caja exige motivo de 5+ caracteres', async () => {
    const { service } = montar();
    await expect(service.cambiarEstado(20n, { estado: 'ANULADO', motivo: 'no' }, usuario('CAJERO'))).rejects.toMatchObject({ response: { codigo: 'MOTIVO_REQUERIDO' } });
  });

  it('Caja anula con motivo: queda auditado como entregado sin liquidar y avisa a Caja', async () => {
    const { prisma, auditoria, service } = montar();
    const r = await service.cambiarEstado(20n, { estado: 'ANULADO', motivo: 'Cliente no recibió' }, usuario('CAJERO'));
    expect(r.estado).toBe('ANULADO');
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ accion: 'ANULAR', despues: expect.objectContaining({ entregado_sin_liquidar: true }) }));
    expect(prisma.notificacion.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ rol_destino: 'CAJERO' }) }));
  });
});

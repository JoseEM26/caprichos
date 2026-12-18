// El gateway importa @nestjs/jwt (ESM): en las pruebas basta con un doble
jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
jest.mock('../salon/salon.service', () => ({ SalonService: class {} }));
import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { Test } from '@nestjs/testing';
import { PedidosEstadoService } from './pedidos-estado.service';
import { SalonService } from '../salon/salon.service';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { RedisService } from '../../comun/redis/redis.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { EventosGateway } from '../../comun/socket/eventos.gateway';
import { ComandasService } from '../cocina/comandas.service';
import { EntregarLoteDto } from './dto/entregar-lote.dto';

const cajero: any = { partyId: 2n, rol: 'CAJERO', debeCambiar: false };

describe('Entregar todo (lote): cada pedido por su camino de cambiarEstado', () => {
  let service: PedidosEstadoService;
  let prisma: any;
  let pedidos: Record<string, any>;

  beforeEach(async () => {
    pedidos = {
      '10': { id: 10n, codigo: 'CP-L010', modalidad: 'MESA', estado: 'LISTO', pago_estado: 'PAGADO', repartidor_party_id: null, pasa_cocina_en: null },
      '11': { id: 11n, codigo: 'CP-L011', modalidad: 'MESA', estado: 'PREPARANDO', pago_estado: 'PAGADO', repartidor_party_id: null, pasa_cocina_en: null },
      '12': { id: 12n, codigo: 'CP-L012', modalidad: 'MESA', estado: 'LISTO', pago_estado: 'PAGADO', repartidor_party_id: null, pasa_cocina_en: null },
      '13': { id: 13n, codigo: 'CP-L013', modalidad: 'LLEVAR', estado: 'LISTO', pago_estado: 'PENDIENTE', repartidor_party_id: null, pasa_cocina_en: null },
    };
    prisma = {
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
      pedido: {
        findMany: jest.fn(async ({ where }: any) => where.id.in.map((id: bigint) => pedidos[String(id)]).filter(Boolean)),
        findUnique: jest.fn(async ({ where }: any) => pedidos[String(where.id)] ?? null),
        update: jest.fn(async ({ where, data }: any) => ({ ...pedidos[String(where.id)], ...data })),
      },
      pedidoEstadoHistorial: { create: jest.fn() },
      comandaArea: { findMany: jest.fn().mockResolvedValue([]) },
      rolPermiso: { findFirst: jest.fn() },
    };
    const m = await Test.createTestingModule({
      providers: [
        PedidosEstadoService,
        { provide: PrismaService, useValue: prisma },
        { provide: RedisService, useValue: { obtenerCliente: () => ({}) } },
        { provide: AuditoriaService, useValue: { registrar: jest.fn().mockResolvedValue(undefined) } },
        { provide: EventosGateway, useValue: { emitirAdmin: jest.fn() } },
        { provide: SalonService, useValue: { avisarListo: jest.fn() } },
        { provide: ComandasService, useValue: { despejar: jest.fn() } },
      ],
    }).compile();
    service = m.get(PedidosEstadoService);
  });

  it('entrega solo los LISTO y omite los demás con su motivo', async () => {
    const r = await service.entregarLote(['10', '11', '12'], cajero);
    expect(r.entregados).toEqual(['10', '12']);
    expect(r.omitidos).toEqual([{ id: '11', codigo: 'CP-L011', motivo: 'Está en PREPARANDO, solo se entrega lo LISTO' }]);
    const estadosPedidos = prisma.pedido.update.mock.calls.map((c: any[]) => c[0].data.estado);
    expect(estadosPedidos).toEqual(['ENTREGADO', 'ENTREGADO']);
  });

  it('un pedido que falla sus reglas (cobro pendiente) no impide los demás', async () => {
    const r = await service.entregarLote(['13', '10'], cajero);
    expect(r.entregados).toEqual(['10']);
    expect(r.omitidos).toHaveLength(1);
    expect(r.omitidos[0].id).toBe('13');
    expect(r.omitidos[0].codigo).toBe('CP-L013');
    expect(r.omitidos[0].motivo).toMatch(/cobr/i);
  });

  it('un id que no existe se omite con «Pedido no encontrado» y no repite un pedido duplicado', async () => {
    const r = await service.entregarLote(['10', '10', '999'], cajero);
    expect(r.entregados).toEqual(['10']);
    expect(r.omitidos).toEqual([{ id: '999', codigo: null, motivo: 'Pedido no encontrado' }]);
    expect(prisma.pedido.update).toHaveBeenCalledTimes(1);
  });
});

describe('EntregarLoteDto: ids de 1 a 20, numéricos', () => {
  const valida = async (ids: unknown) => validate(plainToInstance(EntregarLoteDto, { ids }));

  it('rechaza lista vacía, más de 20 y ids no numéricos', async () => {
    expect((await valida([])).length).toBeGreaterThan(0);
    expect((await valida(Array.from({ length: 21 }, (_, i) => String(i + 1)))).length).toBeGreaterThan(0);
    expect((await valida(['12', 'CP-1'])).length).toBeGreaterThan(0);
    expect((await valida([12])).length).toBeGreaterThan(0);
    expect((await valida(undefined)).length).toBeGreaterThan(0);
  });

  it('acepta de 1 a 20 ids numéricos', async () => {
    expect(await valida(['1'])).toHaveLength(0);
    expect(await valida(Array.from({ length: 20 }, (_, i) => String(i + 1)))).toHaveLength(0);
  });
});

jest.mock('../../../comun/socket/eventos.gateway', () => ({
  EventosGateway: class {
    emitirAdmin = jest.fn();
    emitirPublico = jest.fn();
  },
}));

import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ContenidoService } from '../contenido.service';
import { PrismaService } from '../../../comun/prisma/prisma.service';
import { AuditoriaService } from '../../auditoria/auditoria.service';
import { EventosGateway } from '../../../comun/socket/eventos.gateway';
import { OfertasService } from '../../ofertas/ofertas.service';

describe('Banner que redirige a una promoción', () => {
  let service: ContenidoService;
  let prisma: any;
  const usuario = { partyId: BigInt(10), rol: 'ADMIN', debeCambiar: false };

  beforeEach(async () => {
    prisma = {
      versionCarta: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn(async ({ data }) => ({ id: BigInt(1), ...data })), update: jest.fn(), updateMany: jest.fn() },
      parametro: { findUnique: jest.fn().mockResolvedValue(null) },
      rankingMes: { findMany: jest.fn().mockResolvedValue([]) },
      novedad: { findMany: jest.fn().mockResolvedValue([]) },
      destacada: { findMany: jest.fn().mockResolvedValue([]) },
      oferta: { findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
      categoria: { findMany: jest.fn().mockResolvedValue([]) },
      producto: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const module = await Test.createTestingModule({
      providers: [
        ContenidoService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditoriaService, useValue: { registrar: jest.fn() } },
        { provide: EventosGateway, useValue: { emitirAdmin: jest.fn() } },
        { provide: OfertasService, useValue: { actualizarOferta: jest.fn() } },
      ],
    }).compile();
    service = module.get(ContenidoService);
  });

  const banner = (enlace: any) => ({ modo: 'IMAGENES', imagenes: [{ id: 'b1', url: '/archivos/a.webp', alt: 'x', activo: true, enlace }] });

  it('guarda el banner con destino promoción cuando la promoción existe', async () => {
    prisma.oferta.findMany.mockResolvedValue([{ id: BigInt(7) }]);
    await service.guardarBorradorDiseno({ contenido: { banner: banner({ tipo: 'OFERTA', valor: '7' }) } } as any, usuario);
    const data = prisma.versionCarta.create.mock.calls[0][0].data;
    expect(data.contenido.banner.imagenes[0].enlace).toEqual({ tipo: 'OFERTA', valor: '7' });
  });

  it('rechaza con 400 un destino promoción que no existe y no guarda', async () => {
    prisma.oferta.findMany.mockResolvedValue([]);
    await expect(service.guardarBorradorDiseno({ contenido: { banner: banner({ tipo: 'OFERTA', valor: '99' }) } } as any, usuario)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.versionCarta.create).not.toHaveBeenCalled();
  });

  it('rechaza un destino promoción sin id', async () => {
    await expect(service.guardarBorradorDiseno({ contenido: { banner: banner({ tipo: 'OFERTA' }) } } as any, usuario)).rejects.toBeInstanceOf(BadRequestException);
  });

  const publica = async () => {
    prisma.versionCarta.findFirst.mockResolvedValue({ id: BigInt(2), decoracion: 'NINGUNO', organizacion: 'SECCIONES', contenido: { banner: banner({ tipo: 'OFERTA', valor: '7' }) }, publicada_en: null });
    return ((await service.obtenerContenidoPublicoCarta()) as any).banner.imagenes[0];
  };

  it('la carta pública devuelve el destino promoción mientras esté vigente', async () => {
    prisma.oferta.findMany.mockResolvedValue([{ id: BigInt(7) }]);
    expect((await publica()).enlace).toEqual({ tipo: 'OFERTA', valor: '7' });
    const where = prisma.oferta.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ activo: true, archivada: false, visible_carta: true });
  });

  it('si la promoción caducó, se apagó o se archivó el banner cae a la carta (sin enlace)', async () => {
    prisma.oferta.findMany.mockResolvedValue([]);
    expect((await publica()).enlace).toBeUndefined();
  });

  describe('destino «Ver promociones» (sin elegir una)', () => {
    it('lo guarda sin id', async () => {
      await service.guardarBorradorDiseno({ contenido: { banner: banner({ tipo: 'PROMOCIONES' }) } } as any, usuario);
      expect(prisma.versionCarta.create.mock.calls[0][0].data.contenido.banner.imagenes[0].enlace).toEqual({ tipo: 'PROMOCIONES' });
    });

    it('rechaza un tipo inválido', async () => {
      await expect(service.guardarBorradorDiseno({ contenido: { banner: banner({ tipo: 'PROMOS' }) } } as any, usuario)).rejects.toBeInstanceOf(BadRequestException);
    });

    const publicaP = async () => {
      prisma.versionCarta.findFirst.mockResolvedValue({ id: BigInt(2), decoracion: 'NINGUNO', organizacion: 'SECCIONES', contenido: { banner: banner({ tipo: 'PROMOCIONES' }) }, publicada_en: null });
      return ((await service.obtenerContenidoPublicoCarta()) as any).banner.imagenes[0];
    };

    it('la carta pública lo conserva si hoy hay promociones vigentes', async () => {
      prisma.oferta.count.mockResolvedValue(2);
      expect((await publicaP()).enlace).toEqual({ tipo: 'PROMOCIONES' });
      expect(prisma.oferta.count.mock.calls[0][0].where).toMatchObject({ activo: true, archivada: false, visible_carta: true });
    });

    it('lo quita si no hay promociones vigentes', async () => {
      prisma.oferta.count.mockResolvedValue(0);
      expect((await publicaP()).enlace).toBeUndefined();
    });
  });
});

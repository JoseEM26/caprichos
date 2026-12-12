jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
jest.mock('@nestjs/jwt', () => ({ JwtService: jest.fn() }));

import { Test } from '@nestjs/testing';
import { CatalogoController } from './catalogo.controller';
import { CatalogoService, MAX_IMAGENES_PRODUCTO, imagenesVista } from './catalogo.service';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';

/** Galería de imágenes extra por producto. */
describe('Catálogo: imágenes extra del producto', () => {
  let service: CatalogoService;
  let prisma: any;
  const img = (id: bigint, orden: number, ruta = `f${id}.jpg`) => ({ id, archivo_id: id + 100n, orden, archivo: { ruta } });

  beforeEach(async () => {
    prisma = {
      producto: { findUnique: jest.fn().mockResolvedValue({ id: 1n }) },
      archivo: { findMany: jest.fn().mockImplementation(({ where }: any) => Promise.resolve(where.id.in.map((id: bigint) => ({ id })))) },
      productoImagen: {
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockImplementation((a: any) => a),
      },
      $transaction: jest.fn().mockImplementation((ops: any[]) => Promise.all(ops)),
    };
    const mod = await Test.createTestingModule({
      providers: [CatalogoService, { provide: PrismaService, useValue: prisma }, { provide: AuditoriaService, useValue: { registrar: jest.fn() } }],
    }).compile();
    service = mod.get(CatalogoService);
  });

  it('agrega al final de la galería y devuelve la lista', async () => {
    prisma.productoImagen.findMany
      .mockResolvedValueOnce([{ orden: 0 }, { orden: 1 }])
      .mockResolvedValueOnce([img(5n, 0), img(6n, 2)]);
    const r = await service.agregarImagenesProducto(1, ['7', '8']);
    expect(prisma.productoImagen.createMany).toHaveBeenCalledWith({
      data: [{ producto_id: 1n, archivo_id: 7n, orden: 2 }, { producto_id: 1n, archivo_id: 8n, orden: 3 }],
    });
    expect(r.imagenes[0]).toEqual({ id: '5', archivoId: '105', url: '/archivos/f5.jpg', orden: 0 });
  });

  it('rechaza pasar del límite, lista vacía y archivos inexistentes', async () => {
    prisma.productoImagen.findMany.mockResolvedValue(Array.from({ length: MAX_IMAGENES_PRODUCTO }, (_, i) => ({ orden: i })));
    await expect(service.agregarImagenesProducto(1, ['7'])).rejects.toMatchObject({ response: { codigo: 'LIMITE_IMAGENES' } });
    prisma.productoImagen.findMany.mockResolvedValue([]);
    await expect(service.agregarImagenesProducto(1, [])).rejects.toMatchObject({ response: { codigo: 'IMAGENES_VACIAS' } });
    prisma.archivo.findMany.mockResolvedValue([]);
    await expect(service.agregarImagenesProducto(1, ['7'])).rejects.toMatchObject({ response: { codigo: 'ARCHIVO_NO_ENCONTRADO' } });
    prisma.producto.findUnique.mockResolvedValue(null);
    await expect(service.agregarImagenesProducto(9, ['7'])).rejects.toMatchObject({ response: { codigo: 'PRODUCTO_NO_ENCONTRADO' } });
  });

  it('quita solo imágenes de ese producto', async () => {
    await service.quitarImagenProducto(1, 5);
    expect(prisma.productoImagen.deleteMany).toHaveBeenCalledWith({ where: { id: 5n, producto_id: 1n } });
    prisma.productoImagen.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.quitarImagenProducto(1, 99)).rejects.toMatchObject({ response: { codigo: 'IMAGEN_NO_ENCONTRADA' } });
  });

  it('reordena y exige el conjunto completo', async () => {
    prisma.productoImagen.findMany.mockResolvedValue([img(5n, 0), img(6n, 1), img(7n, 2)]);
    await service.ordenarImagenesProducto(1, [7, 5, 6]);
    expect(prisma.productoImagen.update.mock.calls.map((c: any) => [c[0].where.id, c[0].data.orden])).toEqual([[7n, 0], [5n, 1], [6n, 2]]);
    await expect(service.ordenarImagenesProducto(1, [7, 5])).rejects.toMatchObject({ response: { codigo: 'ORDEN_IMAGENES_INVALIDO' } });
    await expect(service.ordenarImagenesProducto(1, [7, 5, 5])).rejects.toMatchObject({ response: { codigo: 'ORDEN_IMAGENES_INVALIDO' } });
    await expect(service.ordenarImagenesProducto(1, [7, 5, 99])).rejects.toMatchObject({ response: { codigo: 'ORDEN_IMAGENES_INVALIDO' } });
  });

  it('imagenesVista: sin extras devuelve lista vacía', () => {
    expect(imagenesVista(undefined)).toEqual([]);
    expect(imagenesVista([])).toEqual([]);
  });

  it('los endpoints exigen el permiso de editar catálogo', () => {
    for (const m of ['agregarImagenes', 'quitarImagen', 'ordenarImagenes'] as const) {
      expect(Reflect.getMetadata('permiso', CatalogoController.prototype[m])).toEqual({ modulo: 'catalogo', accion: 'editar' });
    }
  });
});

describe('Carta y detalle admin devuelven imagenes', () => {
  const img = (id: bigint, orden: number) => ({ id, archivo_id: id + 100n, orden, archivo: { ruta: `f${id}.jpg` } });
  it('la carta pública trae imagenes en orden y [] sin extras', async () => {
    const prisma: any = {
      stockSabor: { findMany: jest.fn().mockResolvedValue([]) },
      conteoApertura: { findMany: jest.fn().mockResolvedValue([]) },
      agotado: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      opcionRequiere: { findMany: jest.fn().mockResolvedValue([]) },
      producto: { findMany: jest.fn().mockResolvedValue([]) },
      oferta: { findMany: jest.fn().mockResolvedValue([]) },
      categoria: { findMany: jest.fn() },
    };
    const base = { descripcion: null, precio: 8, oculto: false, agotado_hasta: null, no_suma_beneficios: false, controla_stock: false, foto_archivo: { ruta: 'a.jpg' }, tamanos: [], sabores: [], grupos: [] };
    prisma.categoria.findMany.mockResolvedValue([{
      id: 1n, nombre: 'Termos', orden: 1, oculta: false,
      productos: [
        { ...base, id: 10n, nombre: 'Termo', imagenes: [img(1n, 0), img(2n, 1)] },
        { ...base, id: 11n, nombre: 'Simple' },
      ],
    }]);
    const mod = await Test.createTestingModule({
      providers: [CatalogoService, { provide: PrismaService, useValue: prisma }, { provide: AuditoriaService, useValue: { registrar: jest.fn() } }],
    }).compile();
    const [termo, simple] = (await mod.get(CatalogoService).obtenerCarta())[0].productos;
    expect(termo.imagenes!.map((i) => i.url)).toEqual(['/archivos/f1.jpg', '/archivos/f2.jpg']);
    expect(termo.fotoUrl).toBe('/archivos/a.jpg');
    expect(simple.imagenes).toEqual([]);
  });
});

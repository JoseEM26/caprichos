import { readFileSync } from 'fs';
import { join } from 'path';
import { BadRequestException } from '@nestjs/common';
jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class { emitirAdmin() {} } }));
import { OfertasService } from './ofertas.service';
import { productoRegaloElegido, productosDeRegalo, regalosDisponibles } from './regalo-compra';

const LIMA_21H59 = new Date('2026-11-05T02:59:00.000Z');
const DONAS = 5n;
const GALLETAS = 6n;

// Carta: bebidas (2) = 30 Bebida, 31 Agua; donas (5) = 40 activo, 41 oculto; galletas (6) = 50
const PRODUCTOS = [
  { id: 30n, nombre: 'Bebida', categoria_id: 2n, oculto: false },
  { id: 31n, nombre: 'Agua', categoria_id: 2n, oculto: false },
  { id: 40n, nombre: 'Dona de manjar', categoria_id: DONAS, oculto: false },
  { id: 41n, nombre: 'Dona oculta', categoria_id: DONAS, oculto: true },
  { id: 50n, nombre: 'Galleta', categoria_id: GALLETAS, oculto: false },
];

/** Simula el where de Prisma de producto: id in, categoria_id in y oculto (OR incluido). */
function fakePrisma(extra: Record<string, unknown> = {}) {
  const coincide = (p: any, where: any): boolean => {
    if (where.OR) return where.OR.some((w: any) => coincide(p, w));
    return Object.entries(where).every(([k, v]: [string, any]) => {
      if (k === 'id') return v.in.some((x: bigint) => x === p.id);
      if (k === 'categoria_id') return v.in.some((x: bigint) => x === p.categoria_id);
      return p[k] === v;
    });
  };
  return {
    producto: {
      findMany: jest.fn(({ where }: any) => Promise.resolve(PRODUCTOS.filter((p) => coincide(p, where)))),
      count: jest.fn(({ where }: any) => Promise.resolve(PRODUCTOS.filter((p) => coincide(p, where)).length)),
    },
    categoria: {
      count: jest.fn(({ where }: any) => Promise.resolve(where.id.in.length)),
      findMany: jest.fn(() => Promise.resolve([])),
    },
    ...extra,
  } as any;
}

function regaloCategoria(extra: Record<string, unknown> = {}) {
  return {
    id: 10n,
    nombre: 'Compra 6 donas y elige un regalo',
    tipo: 'REGALO',
    activo: true,
    orden: 0,
    dias: [],
    hora_desde: null,
    hora_hasta: null,
    fecha_desde: null,
    fecha_hasta: null,
    canales: ['CARTA'],
    modalidades: [],
    limite_usos: null,
    usos_actuales: 0,
    lleva: 6,
    compra_minima: null,
    alcance_producto_id: null,
    alcance_categoria_id: DONAS,
    alcance_categoria_ids: [DONAS],
    regalo_producto_ids: [],
    regalo_categoria_ids: [GALLETAS],
    regalo_cantidad: 1,
    incluye_envio_gratis: false,
    ...extra,
  };
}

describe('migración: la columna regalo_categoria_ids', () => {
  it('la migración 20270417100000 agrega la columna BIGINT[] con default vacío', () => {
    const sql = readFileSync(join(__dirname, '../../../prisma/migrations/20270417100000_oferta_regalo_categoria/migration.sql'), 'utf8');
    expect(sql).toContain('ALTER TABLE "oferta" ADD COLUMN "regalo_categoria_ids" BIGINT[] NOT NULL DEFAULT ARRAY[]::BIGINT[];');
  });
});

describe('REGALO por categoría: unión de productos', () => {
  it('une sueltos y activos de la categoría, sin repetir (40 suelto y de donas) y sin los ocultos (41)', async () => {
    const ids = await productosDeRegalo(fakePrisma(), { regalo_producto_ids: [30n, 40n], regalo_categoria_ids: [DONAS, GALLETAS] });
    expect(ids.map(String)).toEqual(['30', '40', '50']);
  });

  it('una oferta solo con categoría trae los activos de la categoría', async () => {
    const ids = await productosDeRegalo(fakePrisma(), { regalo_producto_ids: [], regalo_categoria_ids: [DONAS] });
    expect(ids.map(String)).toEqual(['40']);
  });

  it('la oferta solo con categoría cuenta como regalo disponible', async () => {
    const prisma = { oferta: { findMany: jest.fn(() => Promise.resolve([regaloCategoria()])) }, parametro: { findUnique: jest.fn(() => Promise.resolve(null)) } } as any;
    const disponibles = await regalosDisponibles(prisma, {
      lineas: [{ productoId: 1n, categoriaId: DONAS, cantidad: 6, subtotal: 30 }],
      subtotal: 30,
      canal: 'CARTA',
      ahora: LIMA_21H59,
    });
    expect(disponibles).toHaveLength(1);
    expect(disponibles[0].cumple).toBe(true);
  });
});

describe('REGALO por categoría: producto elegido', () => {
  it('acepta el elegido de la categoría', async () => {
    const union = await productosDeRegalo(fakePrisma(), { regalo_producto_ids: [30n], regalo_categoria_ids: [GALLETAS] });
    expect(productoRegaloElegido(union, '50')).toBe(50n);
  });

  it('un elegido fuera de la unión cae al primero de la unión', async () => {
    const union = await productosDeRegalo(fakePrisma(), { regalo_producto_ids: [30n], regalo_categoria_ids: [GALLETAS] });
    // 40 es de donas, no de esta oferta
    expect(productoRegaloElegido(union, '40')).toBe(30n);
  });
});

describe('REGALO por categoría: validación al guardar', () => {
  // OfertasService sin constructor: solo usa this.prisma en validarRegalo
  const servicio = (prisma: any) => Object.assign(Object.create(OfertasService.prototype), { prisma }) as any;

  it('rechaza una oferta sin productos ni categorías', async () => {
    const svc = servicio(fakePrisma());
    await expect(svc.validarRegalo({ lleva: 6, compraMinima: null, regaloIds: [], regaloCatIds: [] })).rejects.toThrow(BadRequestException);
    await expect(svc.validarRegalo({ lleva: 6, compraMinima: null, regaloIds: [], regaloCatIds: [] })).rejects.toMatchObject({
      response: { codigo: 'REGALO_SIN_PRODUCTO' },
    });
  });

  it('acepta solo una categoría que existe', async () => {
    const svc = servicio(fakePrisma());
    await expect(svc.validarRegalo({ lleva: 6, compraMinima: null, regaloIds: [], regaloCatIds: ['5'] })).resolves.toBeUndefined();
  });

  it('rechaza una categoría que no existe', async () => {
    const prisma = fakePrisma();
    prisma.categoria.count = jest.fn(() => Promise.resolve(0));
    const svc = servicio(prisma);
    await expect(svc.validarRegalo({ lleva: 6, compraMinima: null, regaloIds: [], regaloCatIds: ['999'] })).rejects.toMatchObject({
      response: { codigo: 'REGALO_CATEGORIA_NO_EXISTE' },
    });
  });
});

describe('REGALO por categoría: lista que ve el cliente (regaloProductos)', () => {
  it('la lista une sueltos y activos de la categoría, sin repetir y por nombre', async () => {
    const svc = Object.assign(Object.create(OfertasService.prototype), { prisma: fakePrisma() }) as any;
    const [item] = await svc.conDisponibilidad([
      { id: '10', tipo: 'REGALO', regaloProductoIds: ['31', '40'], regaloCategoriaIds: ['5', '6'] },
    ]);
    expect(item.regaloProductos).toEqual([
      { id: '31', nombre: 'Agua' },
      { id: '40', nombre: 'Dona de manjar' },
      { id: '50', nombre: 'Galleta' },
    ]);
  });
});

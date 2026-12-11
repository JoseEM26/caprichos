import { readFileSync } from 'fs';
import { join } from 'path';
import { BadRequestException } from '@nestjs/common';
jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class { emitirAdmin() {} } }));
import { OfertasService } from './ofertas.service';
import {
  cumpleCondicionRegalo,
  envioGratisPorOfertasDelPedido,
  regalosDisponibles,
  validarLineaMarcadaRegalo,
} from './regalo-compra';

const LIMA_21H59 = new Date('2026-11-05T02:59:00.000Z');
const DONA = 40n; // producto de la compra (una dona)
const DONAS = 5n; // categoría de donas
const TAM_UNIDAD = 901n; // ListaValor «Unidad» (1 dona)
const TAM_MEDIA = 902n; // ListaValor «Media docena» (6 donas, otro precio)

/** REGALO por cantidad de donas, con lo que se pase en extra. */
function regalo(extra: Record<string, unknown> = {}) {
  return {
    id: 10n,
    nombre: 'Promo regalo',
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
    alcance_tamano_valor_id: null,
    independiente: false,
    regalo_producto_ids: [30n],
    regalo_categoria_ids: [],
    regalo_cantidad: 1,
    incluye_envio_gratis: false,
    ...extra,
  };
}

/** Línea de la compra: `cantidad` son presentaciones. */
function linea(extra: Record<string, unknown>) {
  return { productoId: DONA, categoriaId: DONAS, tamanoValorId: null, ofertaId: null, cantidad: 1, subtotal: 0, ...extra } as any;
}

function fakePrisma(ofertas: any[] = [], pedidoLineas: any[] = []) {
  return {
    oferta: {
      findMany: jest.fn(({ where }: any) =>
        Promise.resolve(
          ofertas.filter((o) => {
            // Cubre lo que usan las funciones: OR de ramas (tipo + pedidoLineas), tipo in, id in, incluye_envio_gratis
            const ramas: any[] = where.OR ?? [where];
            const rama = ramas.some((r) => {
              if (r.tipo !== undefined && o.tipo !== r.tipo) return false;
              if (r.pedidoLineas) {
                const req = r.pedidoLineas.some;
                return pedidoLineas.some((l) => l.oferta_id === o.id && l.pedido_id === req.pedido_id && (!req.es_regalo || l.es_regalo === true));
              }
              return true;
            });
            const idOk = where.id?.in ? where.id.in.some((x: bigint) => x === o.id) : true;
            const tipoOk = where.tipo?.in ? where.tipo.in.includes(o.tipo) : true;
            const envioOk = where.incluye_envio_gratis === undefined || o.incluye_envio_gratis === where.incluye_envio_gratis;
            return rama && idOk && tipoOk && envioOk;
          }),
        ),
      ),
      findUnique: jest.fn(({ where }: any) => Promise.resolve(ofertas.find((o) => o.id === where.id) ?? null)),
    },
    parametro: { findUnique: jest.fn(() => Promise.resolve(null)) },
    producto: { findMany: jest.fn(() => Promise.resolve([])), count: jest.fn(() => Promise.resolve(1)) },
    categoria: { count: jest.fn(({ where }: any) => Promise.resolve(where.id.in.length)), findMany: jest.fn(() => Promise.resolve([])) },
    productoTamano: { count: jest.fn(() => Promise.resolve(1)) },
  } as any;
}

describe('migración: tamaño exigido e independiente', () => {
  it('la migración 20270418100000 agrega alcance_tamano_valor_id y independiente', () => {
    const sql = readFileSync(join(__dirname, '../../../prisma/migrations/20270418100000_oferta_regalo_tamano_independiente/migration.sql'), 'utf8');
    expect(sql).toContain('ALTER TABLE "oferta" ADD COLUMN IF NOT EXISTS "alcance_tamano_valor_id" BIGINT;');
    expect(sql).toContain('ALTER TABLE "oferta" ADD COLUMN IF NOT EXISTS "independiente" BOOLEAN NOT NULL DEFAULT false;');
  });
});

describe('REGALO con tamaño exigido', () => {
  it('«Media docena» exigida: 1 media docena cumple; 6 unidades sueltas NO', () => {
    const o = regalo({ lleva: 1, alcance_producto_id: DONA, alcance_categoria_ids: [], alcance_categoria_id: null, alcance_tamano_valor_id: TAM_MEDIA });
    expect(cumpleCondicionRegalo(o, { lineas: [linea({ tamanoValorId: TAM_MEDIA, cantidad: 1 })], subtotal: 30 })).toBe(true);
    expect(cumpleCondicionRegalo(o, { lineas: [linea({ tamanoValorId: TAM_UNIDAD, cantidad: 6 })], subtotal: 30 })).toBe(false);
  });

  it('«Unidad» exigida: 6 presentaciones de unidad cumplen; 1 media docena no cuenta', () => {
    const o = regalo({ alcance_producto_id: DONA, alcance_categoria_ids: [], alcance_categoria_id: null, alcance_tamano_valor_id: TAM_UNIDAD });
    expect(cumpleCondicionRegalo(o, { lineas: [linea({ tamanoValorId: TAM_UNIDAD, cantidad: 6 })], subtotal: 30 })).toBe(true);
    expect(cumpleCondicionRegalo(o, { lineas: [linea({ tamanoValorId: TAM_MEDIA, cantidad: 1 })], subtotal: 30 })).toBe(false);
  });

  it('sin tamaño exigido, cualquier tamaño cuenta (como antes)', () => {
    const o = regalo({ alcance_producto_id: DONA, alcance_categoria_ids: [], alcance_categoria_id: null });
    const lineas = [linea({ tamanoValorId: TAM_UNIDAD, cantidad: 3 }), linea({ tamanoValorId: TAM_MEDIA, cantidad: 3 })];
    expect(cumpleCondicionRegalo(o, { lineas, subtotal: 30 })).toBe(true);
  });
});

describe('REGALO independiente', () => {
  const independiente = regalo({ independiente: true, alcance_producto_id: DONA, alcance_categoria_ids: [], alcance_categoria_id: null });

  it('cumple con la línea marcada con su ofertaId (producto y cantidad correctos)', () => {
    const lineas = [linea({ ofertaId: 10n, cantidad: 6 })];
    expect(cumpleCondicionRegalo(independiente, { lineas, subtotal: 30 })).toBe(true);
  });

  it('NO cumple solo por cantidad: 6 donas sin marcar no la activan', () => {
    expect(cumpleCondicionRegalo(independiente, { lineas: [linea({ cantidad: 6 })], subtotal: 30 })).toBe(false);
  });

  it('una línea marcada con otra promo no cuenta para esta', () => {
    expect(cumpleCondicionRegalo(independiente, { lineas: [linea({ ofertaId: 99n, cantidad: 6 })], subtotal: 30 })).toBe(false);
  });

  it('la línea marcada con menos presentaciones que lleva no cumple', () => {
    expect(cumpleCondicionRegalo(independiente, { lineas: [linea({ ofertaId: 10n, cantidad: 5 })], subtotal: 25 })).toBe(false);
  });

  it('regalosDisponibles la muestra con cumple=false sin marca y true con la marca', async () => {
    const prisma = fakePrisma([independiente]);
    const sinMarca = await regalosDisponibles(prisma, { lineas: [linea({ cantidad: 6 })], subtotal: 30, canal: 'CARTA', ahora: LIMA_21H59 });
    expect(sinMarca[0].cumple).toBe(false);
    const conMarca = await regalosDisponibles(prisma, { lineas: [linea({ ofertaId: 10n, cantidad: 6 })], subtotal: 30, canal: 'CARTA', ahora: LIMA_21H59 });
    expect(conMarca[0].cumple).toBe(true);
  });
});

describe('validar la línea marcada de una promo REGALO', () => {
  const independiente = { ...regalo({ independiente: true, lleva: 1, alcance_producto_id: DONA, alcance_categoria_ids: [], alcance_categoria_id: null, alcance_tamano_valor_id: TAM_MEDIA }), nombre: 'Media docena gratis' };
  const vigencia = { canal: 'CARTA', ahora: LIMA_21H59 };

  it('acepta el producto y tamaño exigidos con la cantidad mínima', () => {
    expect(() => validarLineaMarcadaRegalo(independiente, vigencia, linea({ productoId: DONA, tamanoValorId: TAM_MEDIA, cantidad: 1 }))).not.toThrow();
  });

  it('rechaza un tamaño distinto del exigido (6 unidades en vez de una media docena)', () => {
    expect(() => validarLineaMarcadaRegalo(independiente, vigencia, linea({ tamanoValorId: TAM_UNIDAD, cantidad: 6 }))).toThrow(BadRequestException);
    expect(() => validarLineaMarcadaRegalo(independiente, vigencia, linea({ tamanoValorId: TAM_UNIDAD, cantidad: 6 }))).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ codigo: 'PROMO_NO_APLICA' }) }),
    );
  });

  it('rechaza un producto que no es el de la promo', () => {
    expect(() => validarLineaMarcadaRegalo(independiente, vigencia, linea({ productoId: 77n, tamanoValorId: TAM_MEDIA, cantidad: 1 }))).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ codigo: 'PROMO_NO_APLICA' }) }),
    );
  });

  it('rechaza menos presentaciones que lleva', () => {
    const conLleva = { ...independiente, lleva: 2 };
    expect(() => validarLineaMarcadaRegalo(conLleva, vigencia, linea({ tamanoValorId: TAM_MEDIA, cantidad: 1 }))).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ codigo: 'PROMO_CANTIDAD_INSUFICIENTE' }) }),
    );
  });

  it('rechaza una promo fuera de canal (o de usos) con PROMO_NO_VIGENTE', () => {
    expect(() => validarLineaMarcadaRegalo(independiente, { canal: 'MOZO', ahora: LIMA_21H59 }, linea({ tamanoValorId: TAM_MEDIA, cantidad: 1 }))).toThrow(
      expect.objectContaining({ response: expect.objectContaining({ codigo: 'PROMO_NO_VIGENTE' }) }),
    );
  });
});

describe('validación al guardar: tamaño e independiente', () => {
  const servicio = (prisma: any) => Object.assign(Object.create(OfertasService.prototype), { prisma }) as any;
  const base = { lleva: 1, compraMinima: null, regaloIds: ['30'], regaloCatIds: [] };

  it('tamaño sin producto: error claro', async () => {
    await expect(servicio(fakePrisma()).validarRegalo({ ...base, alcanceProductoId: null, alcanceTamanoValorId: '902' })).rejects.toMatchObject({
      response: { codigo: 'TAMANO_SIN_PRODUCTO' },
    });
  });

  it('independiente sin producto: error claro', async () => {
    await expect(servicio(fakePrisma()).validarRegalo({ ...base, alcanceProductoId: null, independiente: true })).rejects.toMatchObject({
      response: { codigo: 'INDEPENDIENTE_SIN_PRODUCTO' },
    });
  });

  it('tamaño que el producto no tiene: error', async () => {
    const prisma = fakePrisma();
    prisma.productoTamano.count = jest.fn(() => Promise.resolve(0));
    await expect(servicio(prisma).validarRegalo({ ...base, alcanceProductoId: '40', alcanceTamanoValorId: '902' })).rejects.toMatchObject({
      response: { codigo: 'TAMANO_NO_DEL_PRODUCTO' },
    });
  });

  it('producto con tamaño y promo independiente: se acepta', async () => {
    await expect(servicio(fakePrisma()).validarRegalo({ ...base, alcanceProductoId: '40', alcanceTamanoValorId: '902', independiente: true })).resolves.toBeUndefined();
  });
});

describe('envío gratis con promo independiente', () => {
  const pedido = { id: 1n, canal: 'CARTA', modalidad: 'DELIVERY', creado_en: LIMA_21H59 };
  const indep = regalo({ independiente: true, alcance_producto_id: DONA, alcance_categoria_ids: [], alcance_categoria_id: null, incluye_envio_gratis: true });

  it('solo la marca en el pedido no da el envío gratis', async () => {
    const lineas = [{ oferta_id: 10n, pedido_id: 1n, es_regalo: false }];
    expect(await envioGratisPorOfertasDelPedido(fakePrisma([indep], lineas), pedido)).toBe(false);
  });

  it('con su línea de regalo en el pedido, el envío queda en gratis', async () => {
    const lineas = [
      { oferta_id: 10n, pedido_id: 1n, es_regalo: false },
      { oferta_id: 10n, pedido_id: 1n, es_regalo: true },
    ];
    expect(await envioGratisPorOfertasDelPedido(fakePrisma([indep], lineas), pedido)).toBe(true);
  });
});

describe('compra mínima en una promo con producto y cantidad', () => {
  it('un pedido grande de otras cosas NO abre el regalo (solo las unidades del producto)', () => {
    const o = regalo({ independiente: false, lleva: 2, compra_minima: 16, alcance_producto_id: DONA, alcance_categoria_ids: [], alcance_categoria_id: null });
    expect(cumpleCondicionRegalo(o, { lineas: [], subtotal: 73 })).toBe(false);
  });
});

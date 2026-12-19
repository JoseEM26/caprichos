jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class { emitirAdmin() {} } }));

import { Test } from '@nestjs/testing';
import { OfertasService } from './ofertas.service';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { RedisService } from '../../comun/redis/redis.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { EventosGateway } from '../../comun/socket/eventos.gateway';

/**
 * Alternativas de una parte por tamaño. Combo «Capriquitos»: Junior (7) y Regular (8).
 * La parte FIJO «OSO» (17) tiene: AUTO (37) solo para Junior, BICI (38) solo para Regular y PELOTA (39) para todos.
 */
describe('Combo: alternativas de una parte por tamaño', () => {
  let service: OfertasService;
  let stock: Record<string, number>;
  const alt = (producto_id: bigint, nombre: string, tamano_valor_id: bigint | null, orden: number) => ({
    producto_id, cantidad: 1, orden, tamano_valor_id, producto: { nombre },
  });
  const parte = (reemplazos: any[], extra: Record<string, unknown> = {}) => ({
    id: 1n, tipo: 'FIJO', cantidad: 1, categorias: [], productos: [17n], reemplazos, tamano_id: null, tamano: null,
    paquete_grupo: null, paquete_nombre: null, sabores_ids: [], productos_excluidos_ids: [], cupos_producto: null,
    mostrar_imagenes: false, cantidad_por_tamano: null, opcional: false, cantidad_min: 0, cantidad_max: null,
    incluida_por_defecto: true, precio_extra: null, ...extra,
  });
  const oferta = (partes: any[], conTamanos = true) => ({
    id: 4n, tipo: 'COMBO', nombre: 'Capriquitos', descripcion: null, lleva: null, paga: null, alcance_categoria_id: null,
    alcance_producto_id: 19n, descuento_tipo: null, descuento_valor: null, compra_minima: null, dias: [], hora_desde: null,
    hora_hasta: null, fecha_desde: null, fecha_hasta: null, canales: ['CARTA'], limite_usos: null, usos_actuales: 0,
    no_suma_beneficios: false, orden: 1, activo: true, creado_en: new Date(), categoria: null, producto: { id: 19n, nombre: 'CAJA' },
    imagen_archivo_id: null, imagen_archivo: null, mostrar_en_saludo_bot: false, solo_primera_compra: false, visible_carta: true,
    combosPrecio: !conTamanos
      ? []
      : [
          { tamano_valor_id: 7n, tamano_valor: { nombre: 'Junior' }, precio: 23, descripcion: null, foto_archivo_id: null, foto_archivo: null },
          { tamano_valor_id: 8n, tamano_valor: { nombre: 'Regular' }, precio: 27, descripcion: null, foto_archivo_id: null, foto_archivo: null },
        ],
    combosParte: partes,
  });
  const reemplazosConTamano = [alt(37n, 'AUTO', 7n, 0), alt(38n, 'BICI', 8n, 1), alt(39n, 'PELOTA', null, 2)];
  const prod = (id: bigint, nombre: string) => ({
    id, nombre, categoria_id: 8n, oculto: false, agotado_hasta: null, controla_stock: true,
    stocks: [{ cantidad: stock[String(id)] ?? 0 }], sabores: [],
    foto_archivo: null, categoria: { nombre: 'Juguetes', area_id: 1n, area: { nombre: 'Salon' } },
  });
  let combo: any;
  let prisma: any;

  beforeEach(async () => {
    stock = { '17': 0, '37': 5, '38': 0, '39': 0, '40': 5 };
    combo = oferta([parte(reemplazosConTamano)]);
    prisma = {
      oferta: { findMany: jest.fn(async () => [combo]), findUnique: jest.fn(async () => combo) },
      producto: {
        findMany: jest.fn(async ({ select }: any) =>
          select?.grupos ? [] : [prod(17n, 'OSO'), prod(37n, 'AUTO'), prod(38n, 'BICI'), prod(39n, 'PELOTA'), prod(40n, 'PAPAS')],
        ),
      },
      categoria: { findMany: jest.fn().mockResolvedValue([]) },
      opcionRequiere: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const mod = await Test.createTestingModule({
      providers: [
        OfertasService,
        { provide: PrismaService, useValue: prisma },
        { provide: RedisService, useValue: { obtenerCliente: () => ({ get: jest.fn(), set: jest.fn(), del: jest.fn() }) } },
        { provide: AuditoriaService, useValue: { registrar: jest.fn() } },
        { provide: EventosGateway, useValue: { emitirAdmin: jest.fn() } },
      ],
    }).compile();
    service = mod.get(OfertasService);
  });

  const elegir = (productoId: string) => [{ parteId: '1', productoId }];

  it('se leen con su tamaño (null = todos los tamaños)', async () => {
    const o = await service.obtenerOfertaPorId(4n);
    const alts = o.combosParte![0].alternativas!;
    expect(alts.map((a) => [a.id, a.tamanoValorId])).toEqual([['37', '7'], ['38', '8'], ['39', null]]);
  });

  it('Junior ofrece su alternativa y la de todos; Regular ofrece la suya y la de todos', async () => {
    stock['39'] = 3;
    stock['38'] = 2;
    await expect(service.resolverPartesCombo(4n, elegir('37'), 1, undefined, 7)).resolves.toBeDefined();
    await expect(service.resolverPartesCombo(4n, elegir('39'), 1, undefined, 7)).resolves.toBeDefined();
    await expect(service.resolverPartesCombo(4n, elegir('38'), 1, undefined, 8)).resolves.toBeDefined();
    await expect(service.resolverPartesCombo(4n, elegir('39'), 1, undefined, 8)).resolves.toBeDefined();
  });

  it('elegir una alternativa de otro tamaño se rechaza', async () => {
    stock['38'] = 2;
    stock['37'] = 5;
    await expect(service.resolverPartesCombo(4n, elegir('38'), 1, undefined, 7)).rejects.toMatchObject({ response: { codigo: 'COMBO_PARTE_NO_PERMITIDA' } });
    await expect(service.resolverPartesCombo(4n, elegir('37'), 1, undefined, 8)).rejects.toMatchObject({ response: { codigo: 'COMBO_PARTE_NO_PERMITIDA' } });
  });

  it('la disponibilidad por tamaño solo cuenta las alternativas de ese tamaño', async () => {
    stock['37'] = 0;
    stock['38'] = 2;
    const o = await service.obtenerOfertaPorId(4n);
    expect(o.disponiblePorTamano).toEqual({ '7': false, '8': true });
    expect(o.disponible).toBe(true);
    await expect(service.resolverPartesCombo(4n, elegir('37'), 1, undefined, 7)).rejects.toBeDefined();
  });

  it('una parte con cantidad 0 en un tamaño no bloquea ese tamaño', async () => {
    stock['37'] = 5;
    stock['38'] = 0;
    stock['39'] = 0;
    stock['40'] = 0;
    combo = oferta([parte(reemplazosConTamano), parte([], { id: 2n, productos: [40n], cantidad_por_tamano: { '7': 0 } })]);
    const o = await service.obtenerOfertaPorId(4n);
    expect(o.disponiblePorTamano).toEqual({ '7': true, '8': false });
    expect(o.disponible).toBe(true);
  });

  it('agotado solo si ningún tamaño se puede armar', async () => {
    stock['37'] = 0;
    const o = await service.obtenerOfertaPorId(4n);
    expect(o.disponiblePorTamano).toEqual({ '7': false, '8': false });
    expect(o.disponible).toBe(false);
  });

  it('combo sin alternativas por tamaño (todas null) se comporta igual que antes', async () => {
    combo = oferta([parte([alt(37n, 'AUTO', null, 0), alt(39n, 'PELOTA', null, 1)])]);
    const o = await service.obtenerOfertaPorId(4n);
    expect(o.combosParte![0].alternativas!.map((a) => a.tamanoValorId)).toEqual([null, null]);
    expect(o.disponible).toBe(true);
    await expect(service.resolverPartesCombo(4n, elegir('37'), 1, undefined, 7)).resolves.toBeDefined();
    await expect(service.resolverPartesCombo(4n, elegir('37'), 1, undefined, 8)).resolves.toBeDefined();
  });

  it('combo sin tamaños: las alternativas de todos siguen funcionando', async () => {
    combo = oferta([parte([alt(37n, 'AUTO', null, 0)])], false);
    const o = await service.obtenerOfertaPorId(4n);
    expect(o.disponiblePorTamano).toBeUndefined();
    await expect(service.resolverPartesCombo(4n, elegir('37'))).resolves.toBeDefined();
  });

  describe('guardado de alternativas', () => {
    const guardar = (alternativas: any[]) => {
      const createMany = jest.fn().mockResolvedValue({ count: alternativas.length });
      const tx: any = {
        comboPrecio: { findMany: jest.fn().mockResolvedValue([{ tamano_valor_id: 7n, tamano_valor: { nombre: 'Junior' } }, { tamano_valor_id: 8n, tamano_valor: { nombre: 'Regular' } }]) },
        producto: { findMany: jest.fn(async ({ where }: any) => where.id.in.map((id: bigint) => ({ id }))) },
        comboParteReemplazo: { createMany },
      };
      return { run: () => (service as any).guardarAlternativas(tx, 1n, [17n], alternativas, 4n), createMany };
    };

    it('guarda el tamaño de cada alternativa; el mismo producto puede ir en dos tamaños', async () => {
      const { run, createMany } = guardar([
        { productoId: '37', cantidad: 1, tamanoValorId: '7' },
        { productoId: '37', cantidad: 2, tamanoValorId: '8' },
        { productoId: '39' },
      ]);
      await run();
      expect(createMany.mock.calls[0][0].data).toEqual([
        { combo_parte_id: 1n, producto_id: 37n, orden: 0, cantidad: 1, tamano_valor_id: 7n },
        { combo_parte_id: 1n, producto_id: 37n, orden: 1, cantidad: 2, tamano_valor_id: 8n },
        { combo_parte_id: 1n, producto_id: 39n, orden: 2, cantidad: 1, tamano_valor_id: null },
      ]);
    });

    it('resuelve el tamaño por nombre (combo nuevo, sin id todavía)', async () => {
      const { run, createMany } = guardar([{ productoId: '37', tamanoNombre: 'regular' }]);
      await run();
      expect(createMany.mock.calls[0][0].data[0]).toMatchObject({ producto_id: 37n, tamano_valor_id: 8n });
    });

    it('rechaza un tamaño que no es del combo y el mismo producto repetido en el mismo tamaño', async () => {
      await expect(guardar([{ productoId: '37', tamanoNombre: 'Gigante' }]).run()).rejects.toMatchObject({ response: { codigo: 'COMBO_REEMPLAZO_INVALIDO' } });
      await expect(guardar([{ productoId: '37', tamanoValorId: '99' }]).run()).rejects.toMatchObject({ response: { codigo: 'COMBO_REEMPLAZO_INVALIDO' } });
      await expect(guardar([{ productoId: '37', tamanoValorId: '7' }, { productoId: '37', tamanoValorId: '7' }]).run()).rejects.toMatchObject({ response: { codigo: 'COMBO_REEMPLAZO_INVALIDO' } });
    });
  });
});

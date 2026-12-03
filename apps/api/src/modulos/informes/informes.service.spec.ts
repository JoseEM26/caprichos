import { Test, TestingModule } from '@nestjs/testing';
import { InformesService } from './informes.service';
import { SIN_ABANDONADOS_EN_LINEA } from '../../comun/pago-online-pendiente';
import { PrismaService } from '../../comun/prisma/prisma.service';

const ADMIN = { rol: 'ADMIN' };

describe('InformesService', () => {
  let service: InformesService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      pedido: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 101n,
            total: 35.5,
            estado: 'ENTREGADO',
            canal: 'LOCAL',
            modalidad: 'LOCAL',
            confirmado_en: new Date('2026-10-15T14:00:00Z'),
            entregado_en: new Date('2026-10-15T14:15:00Z'),
            creado_en: new Date('2026-10-15T14:00:00Z'),
            entrega_lat: -12.015,
            entrega_lng: -76.965,
            zona_id: 1n,
            zona: { codigo: 'Z2' },
            lineas: [
              {
                cantidad: 2,
                subtotal: 35.5,
                nombre: 'Frappe Oreo',
                producto: { categoria: { nombre: 'Frappes' } },
              },
            ],
          },
          {
            id: 102n,
            total: 28.0,
            estado: 'ENTREGADO',
            canal: 'CARTA',
            modalidad: 'DELIVERY',
            confirmado_en: new Date('2026-10-15T15:00:00Z'),
            despachado_en: new Date('2026-10-15T15:18:00Z'),
            creado_en: new Date('2026-10-15T15:00:00Z'),
            entrega_lat: -12.05,
            entrega_lng: -76.92,
            zona_id: null,
            zona: null,
            lineas: [
              {
                cantidad: 1,
                subtotal: 28.0,
                nombre: 'Waffle Nutella',
                producto: { categoria: { nombre: 'Waffles' } },
              },
            ],
          },
        ]),
        count: jest.fn().mockResolvedValue(2),
        aggregate: jest.fn().mockResolvedValue({ _sum: { total: 63.5 } }),
        groupBy: jest.fn().mockResolvedValue([
          { estado: 'ENTREGADO', _count: { id: 2 }, _sum: { total: 63.5 } },
        ]),
      },
      pedidoLinea: {
        groupBy: jest.fn().mockResolvedValue([{ producto_id: 1n }, { producto_id: 2n }]),
        findMany: jest.fn().mockResolvedValue([
          {
            nombre: 'Combo Dúo',
            cantidad: 2,
            subtotal: 30,
            producto: { nombre: 'Frappe Oreo', categoria: { nombre: 'Frappes' } },
          },
        ]),
        count: jest.fn().mockResolvedValue(0),
      },
      categoria: {
        count: jest.fn().mockResolvedValue(7),
        findMany: jest.fn().mockResolvedValue([{ nombre: 'Frappes' }, { nombre: 'Waffles' }]),
      },
      cierreCaja: {
        count: jest.fn().mockResolvedValue(3),
        findMany: jest.fn().mockResolvedValue([]),
      },
      cobroPago: {
        findMany: jest.fn().mockResolvedValue([
          { medio: 'EFECTIVO', monto: 35.5, cobro: { en: new Date() } },
          { medio: 'YAPE', monto: 28.0, cobro: { en: new Date() } },
          { medio: 'PLIN', monto: 15.0, cobro: { en: new Date() } },
          { medio: 'TARJETA', monto: 40.0, cobro: { en: new Date() } },
          { medio: 'TRANSFERENCIA', monto: 20.0, cobro: { en: new Date() } },
        ]),
      },
      stock: {
        count: jest.fn().mockResolvedValue(4),
        findMany: jest.fn().mockResolvedValue([]),
      },
      movimientoStock: {
        count: jest.fn().mockResolvedValue(10),
        findMany: jest.fn().mockResolvedValue([]),
      },
      produccion: {
        count: jest.fn().mockResolvedValue(5),
        findMany: jest.fn().mockResolvedValue([]),
      },
      compra: {
        count: jest.fn().mockResolvedValue(8),
        findMany: jest.fn().mockResolvedValue([]),
      },
      customerAccount: {
        count: jest.fn().mockResolvedValue(12),
        findMany: jest.fn().mockResolvedValue([]),
      },
      person: {
        count: jest.fn().mockResolvedValue(6),
        findMany: jest.fn().mockResolvedValue([]),
      },
      consumoPersonal: {
        count: jest.fn().mockResolvedValue(2),
        findMany: jest.fn().mockResolvedValue([]),
      },
      parametro: {
        findUnique: jest.fn(async ({ where }: any) =>
          where.clave === 'stock_control_activo'
            ? { valor: 'si' }
            : { valor: { lat: -12.02, lng: -76.96, nombre: 'Sede X' } },
        ),
      },
      zonaReparto: {
        count: jest.fn().mockResolvedValue(5),
        findMany: jest.fn().mockResolvedValue([
          { codigo: 'Z2', activa: true, poligono: [[-12.01, -76.97], [-12.01, -76.96], [-12.02, -76.96]] },
          { codigo: 'Z3', activa: true },
          { codigo: 'Z4', activa: true },
          { codigo: 'Z5', activa: true },
          { codigo: 'Z7', activa: true },
        ]),
      },
      receta: {
        count: jest.fn().mockResolvedValue(12),
      },
      producto: {
        count: jest.fn().mockResolvedValue(58),
      },
      reclamo: {
        count: jest.fn().mockResolvedValue(1),
      },
      elementoPlano: {
        count: jest.fn().mockResolvedValue(10),
      },
      rankingMes: {
        findMany: jest.fn().mockResolvedValue([
          { anio_mes: '2026-09', puesto: 1, producto: { nombre: 'Frappe Oreo' } },
        ]),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InformesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<InformesService>(InformesService);
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('obtenerResumen', () => {
    it('calcula ventas, pedidos, ticket promedio y tiempo promedio correctamente', async () => {
      const resumen = await service.obtenerResumen({}, ADMIN);
      expect(resumen.kpisS).toHaveLength(4);
      expect(resumen.kpisS[0].n).toBe('VENTAS');
      expect(resumen.kpisS[0].v).toContain('63.50');
      expect(resumen.kpisS[1].n).toBe('PEDIDOS');
      expect(resumen.kpisS[1].v).toBe('2');
      expect(resumen.kpisS[2].n).toBe('TICKET PROMEDIO');
      expect(resumen.kpisS[2].v).toContain('31.75');
      expect(resumen.kpisS[3].n).toBe('TIEMPO DE ENTREGA');
      expect(resumen.pending).toHaveLength(4);
      expect(resumen.porHora.length).toBeGreaterThan(0);
      expect(resumen.legend.length).toBeGreaterThan(0);
      expect(resumen.tops2.length).toBeGreaterThan(0);
      expect(resumen.cats2!.length).toBeGreaterThan(0);
      expect(resumen.porDiaSemana).toHaveLength(7);
      expect(resumen.modalidades.find((m) => m.n === 'Delivery')?.pedidos).toBe(1);
      expect(resumen.porDia[0]).toMatchObject({ fecha: '2026-10-15', pedidos: 2, monto: 's/ 63.50' });
    });

    it('el filtro de canal del escritorio (Salón, Delivery, Web, WhatsApp) filtra de verdad', async () => {
      const salon = await service.obtenerResumen({ canal: 'salon' }, ADMIN);
      expect(salon.kpisS[1].v).toBe('1');
      expect(salon.kpisS[0].v).toContain('35.50');
      const delivery = await service.obtenerResumen({ canal: 'delivery' }, ADMIN);
      expect(delivery.kpisS[1].v).toBe('1');
      const whatsapp = await service.obtenerResumen({ canal: 'whatsapp' }, ADMIN);
      expect(whatsapp.kpisS[1].v).toBe('0');
      // el grupo no se manda a la base como si fuera un canal real
      expect(prisma.pedido.findMany.mock.calls[0][0].where.canal).toBeUndefined();
    });

    it('«En cocina» y «Repartos activos» cuentan los estados reales (PREPARANDO y EN_CAMINO)', async () => {
      await service.obtenerResumen({}, ADMIN);
      const estados = prisma.pedido.count.mock.calls.map(([a]: any) => JSON.stringify(a.where.estado));
      expect(estados).toContain(JSON.stringify({ in: ['COLA', 'PREPARANDO'] }));
      // D: «En cocina» cuenta solo pedidos de hoy
      const cocina = prisma.pedido.count.mock.calls.find(([a]: any) => a.where.estado?.in?.includes('PREPARANDO'));
      expect(cocina![0].where.creado_en.gte).toBeInstanceOf(Date);
      expect(estados).toContain(JSON.stringify('EN_CAMINO'));
    });

    describe('seguridad por rol: el JSON no lleva dinero si no es ADMIN', () => {
      const DINERO = /monto|valor|porCobrar|peak|pagos|cats2|s\/\s|VENTAS|TICKET/;
      const claves = (o: unknown): string[] =>
        o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => [k, ...claves(v)]) : [];

      it.each([['CAJERO'], ['MOZO'], ['SUPERVISOR'], ['COCINA'], ['MARKETING']])('%s no recibe montos ni ventas', async (rol) => {
        const r = await service.obtenerResumen({ desde: '2026-10-01', hasta: '2026-10-31' }, { rol });
        const texto = JSON.stringify(r);
        expect(claves(r).filter((k) => /^(monto|valor|porCobrar|peak|pagos|cats2)$/.test(k))).toEqual([]);
        expect(texto).not.toMatch(DINERO);
        expect(r.kpisS.map((k) => k.n)).toEqual(['PEDIDOS', 'TIEMPO DE ENTREGA']);
        // lo operativo sí llega
        expect(r.porHora.length).toBeGreaterThan(0);
        expect(r.tops2[0].unidades).toBeGreaterThan(0);
      });

      it('sin usuario no hay dinero; roles combinados sin ADMIN tampoco; con ADMIN en la lista sí', async () => {
        expect(JSON.stringify(await service.obtenerResumen({}))).not.toMatch(DINERO);
        const combinado = await service.obtenerResumen({}, { rol: 'CAJERO', roles: ['CAJERO', 'SUPERVISOR', 'COCINA'] });
        expect(JSON.stringify(combinado)).not.toMatch(DINERO);
        const admin = await service.obtenerResumen({}, { rol: 'ADMIN', roles: ['ADMIN'] });
        expect(admin.porCobrar).toBeDefined();
        expect(admin.pagos).toBeDefined();
      });

      it('no consulta el período anterior (comparativo de ventas) para quien no es ADMIN', async () => {
        await service.obtenerResumen({ desde: '2026-10-01', hasta: '2026-10-15' }, { rol: 'SUPERVISOR' });
        expect(prisma.pedido.findMany).toHaveBeenCalledTimes(1);
      });
    });

    it('el filtro de fechas es el día de Lima (venta de 20:00 Lima entra en su día) y trae Por cobrar y Rechazados', async () => {
      await service.obtenerResumen({ desde: '2026-10-05', hasta: '2026-10-05', pago: 'yape', modalidad: 'mesa' }, ADMIN);
      const where = prisma.pedido.findMany.mock.calls[0][0].where;
      expect(where.creado_en.gte.toISOString()).toBe('2026-10-05T05:00:00.000Z');
      expect(where.creado_en.lte.toISOString()).toBe('2026-10-06T04:59:59.999Z');
      expect(where.pago_metodo).toBe('YAPE');
      expect(where.modalidad).toBe('MESA');
      const r = await service.obtenerResumen({}, ADMIN);
      expect(typeof r.porCobrar).toBe('string');
      expect(typeof r.rechazados).toBe('number');
    });

    it('devuelve estado vacío y "Sin datos del período anterior" cuando no hay pedidos', async () => {
      prisma.pedido.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]); // sin pedidos actuales ni anteriores
      const resumen = await service.obtenerResumen({ desde: '2026-01-01', hasta: '2026-01-31' }, ADMIN);
      expect(resumen.kpisS[0].v).toBe('s/ 0.00');
      expect(resumen.kpisS[0].dTxt).toBe('Sin datos del período anterior');
      expect(resumen.kpisS[1].v).toBe('0');
      expect(resumen.kpisS[2].v).toBe('s/ 0.00');
      expect(resumen.kpisS[3].v).toBe('- min');
      expect(resumen.tops2).toEqual([]);
      expect(resumen.cats2).toEqual([]);
      expect(resumen.peak).toBe('Sin ventas en el período');
    });

    it('calcula variación porcentual cuando existe un período anterior con ventas', async () => {
      // Pedidos actuales: 2 pedidos con total 63.5
      // Pedidos anteriores simulados: 1 pedido con total 50.0
      prisma.pedido.findMany
        .mockResolvedValueOnce([
          {
            id: 101n,
            total: 63.5,
            estado: 'ENTREGADO',
            canal: 'LOCAL',
            modalidad: 'LOCAL',
            confirmado_en: new Date('2026-10-15T14:00:00Z'),
            entregado_en: new Date('2026-10-15T14:15:00Z'),
            creado_en: new Date('2026-10-15T14:00:00Z'),
            lineas: [],
          },
        ])
        .mockResolvedValueOnce([
          {
            id: 99n,
            total: 50.0,
            estado: 'ENTREGADO',
            creado_en: new Date('2026-09-15T14:00:00Z'),
          },
        ]);

      const resumen = await service.obtenerResumen({ desde: '2026-10-01', hasta: '2026-10-15' }, ADMIN);
      // (63.5 - 50.0) / 50.0 = +27.0%
      expect(resumen.kpisS[0].dTxt).toContain('+27.0%');
      expect(resumen.kpisS[0].dCol).toBe('var(--cp-ok)');
    });
  });

  describe('obtenerCatalogo', () => {
    it('devuelve los 23 reportes definidos en el catálogo', async () => {
      const catalogo = await service.obtenerCatalogo({});
      expect(catalogo).toHaveLength(23);
      expect(catalogo.map((c) => c.id)).toEqual(
        expect.arrayContaining([
          'resumen',
          'dia',
          'producto',
          'categoria',
          'canal',
          'modalidad',
          'pago',
          'rechazados',
          'cierres',
          'medios',
          'arqueo',
          'cobrar',
          'stockbajo',
          'kardex',
          'mermas',
          'produccion',
          'proveedor',
          'comprasestado',
          'topclientes',
          'cumple',
          'creditos',
          'repartidor',
          'zonas',
        ]),
      );
    });
  });

  describe('obtenerDetalle', () => {
    it('genera el detalle para el reporte de resumen con kpis y filas', async () => {
      const rep = await service.obtenerDetalle('resumen', {});
      expect(rep.id).toBe('resumen');
      expect(rep.kpis.length).toBeGreaterThan(0);
      expect(rep.cols).toEqual(['Estado', 'Pedidos', 'Monto']);
      expect(rep.rows.length).toBeGreaterThan(0);
    });

    it('genera el detalle para stock bajo marcándolo sinFecha', async () => {
      const rep = await service.obtenerDetalle('stockbajo', {});
      expect(rep.sinFecha).toBe(true);
      expect(rep.cols).toContain('Insumo');
    });

    it('genera el detalle para pagos con columnas y filas comparando caja', async () => {
      const rep = await service.obtenerDetalle('pago', {});
      expect(rep.cols).toContain('Medio de pago');
      expect(rep.rows.length).toBe(5);
    });
  });

  describe('informes de caja y ventas alineados con el Cierre', () => {
    const cierre = (caja_id: bigint, resultado: string, esperado: number) => ({
      caja_id, resultado, nota: null,
      caja: { fecha: new Date('2026-11-10T00:00:00Z'), apertura: 50, cerrada_por: 7n },
      medios: [{ medio: 'EFECTIVO', sistema: esperado }],
    });
    beforeEach(() => {
      prisma.party = { findMany: jest.fn().mockResolvedValue([{ id: 7n, persona: { nombres: 'Ana', apellidos: 'Luna' } }]) };
    });

    it('arqueo: lista solo NO_CUADRA, con el cajero que cerró y el esperado de efectivo; aplica el período', async () => {
      prisma.cierreCaja.findMany.mockResolvedValue([cierre(1n, 'NO_CUADRA', 180)]);
      const rep = await service.obtenerDetalle('arqueo', { desde: '2026-11-01', hasta: '2026-11-30' });
      const args = prisma.cierreCaja.findMany.mock.calls[0][0];
      expect(args.where.resultado).toBe('NO_CUADRA');
      expect(args.where.caja.fecha.gte.toISOString()).toBe('2026-11-01T00:00:00.000Z');
      expect(rep.rows[0]).toEqual(['10/11/2026', 'Ana Luna', 's/ 180.00', 'NO_CUADRA', 'Sin nota de descargo']);
    });

    it('cierres: el estado general se calcula, no es siempre Conforme', async () => {
      prisma.cierreCaja.findMany.mockResolvedValue([cierre(1n, 'CUADRA', 100), cierre(2n, 'NO_CUADRA', 100)]);
      const rep = await service.obtenerDetalle('cierres', {});
      expect(rep.kpis[1].v).toBe('1 con diferencia');
      expect(rep.rows[0][2]).toBe('Ana Luna');
    });

    it('medios: agrupa por día de Lima, suma la propina y filtra por período', async () => {
      prisma.cobroPago.findMany.mockResolvedValue([
        { medio: 'EFECTIVO', monto: 10, propina: 2, cobro: { en: new Date('2026-11-11T03:00:00Z') } }, // 10/11 22:00 Lima
        { medio: 'YAPE', monto: 5, propina: 0, cobro: { en: new Date('2026-11-10T20:00:00Z') } },
      ]);
      const rep = await service.obtenerDetalle('medios', { desde: '2026-11-10', hasta: '2026-11-10' });
      expect(prisma.cobroPago.findMany.mock.calls[0][0].where.cobro.en.gte).toBeInstanceOf(Date);
      expect(rep.rows).toEqual([['2026-11-10', 's/ 12.00', 's/ 5.00', 's/ 0.00', 's/ 0.00', 's/ 0.00', 's/ 17.00']]);
    });

    it('pago: no cuenta cobros de pedidos anulados o rechazados', async () => {
      await service.obtenerDetalle('pago', {});
      expect(prisma.cobroPago.findMany.mock.calls[0][0].where.cobro.pedido.estado).toEqual({ notIn: ['RECHAZADO', 'ANULADO'] });
    });

    it('ventas: el filtro de pedidos excluye personal y pagos en línea abandonados (criterio del Cierre)', async () => {
      await service.obtenerDetalle('resumen', {});
      const where = prisma.pedido.groupBy.mock.calls[0][0].where;
      expect(where.es_personal).toBe(false);
      expect(where.AND).toEqual([SIN_ABANDONADOS_EN_LINEA]);
    });

    it('creditos: separa pendiente de pagado y respeta el período', async () => {
      prisma.consumoPersonal.findMany.mockResolvedValue([
        { monto: 20, pagado_en: null, party_id: 3n, party: { persona: { nombres: 'Luis', apellidos: '' } } },
        { monto: 30, pagado_en: new Date(), party_id: 3n, party: { persona: { nombres: 'Luis', apellidos: '' } } },
      ]);
      const rep = await service.obtenerDetalle('creditos', { desde: '2026-11-01', hasta: '2026-11-30' });
      expect(prisma.consumoPersonal.findMany.mock.calls[0][0].where.fecha.lte).toBeInstanceOf(Date);
      expect(rep.cols).toEqual(['Trabajador', 'Consumos', 'Pendiente', 'Pagado', 'Total']);
      expect(rep.rows[0]).toEqual(['Luis', '2', 's/ 20.00', 's/ 30.00', 's/ 50.00']);
    });

    it('repartidor: solo delivery real, sin anulados ni rechazados', async () => {
      await service.obtenerDetalle('repartidor', {});
      const where = prisma.pedido.findMany.mock.calls.at(-1)![0].where;
      expect(where.estado).toEqual({ notIn: ['RECHAZADO', 'ANULADO'] });
      expect(where.AND).toContainEqual({ modalidad: 'DELIVERY' });
      expect(where.OR).toBeUndefined();
    });
  });

  describe('obtenerIndicadores', () => {
    it('devuelve metas del negocio, más vendidos por categoría y promociones', async () => {
      const ind = await service.obtenerIndicadores();
      expect(ind.metas).toHaveLength(6);
      expect(ind.topActual.length).toBeGreaterThan(0);
      expect(ind.topHistorial.length).toBeGreaterThan(0);
      expect(Array.isArray(ind.promocionesVendidas)).toBe(true);
      expect(Array.isArray(ind.productosDescontados)).toBe(true);
      expect(ind.categoriasDisponibles).toEqual(['Frappes', 'Waffles']);
    });

    it('sin filtros no agrega periodo, canal ni tipo de pedido a las consultas', async () => {
      await service.obtenerIndicadores();
      const donde = prisma.pedido.count.mock.calls[0][0].where;
      expect(donde).toEqual({ estado: { notIn: ['RECHAZADO', 'ANULADO'] } });
      expect(prisma.reclamo.count).toHaveBeenCalledWith(undefined);
      expect(prisma.pedidoLinea.count.mock.calls[0][0].where).toEqual({ producto: { agotado_hasta: { not: null } } });
    });

    it('el rango va en hora de Lima y se aplica con canal, tipo de pedido y categoría', async () => {
      await service.obtenerIndicadores({ desde: '2026-11-14', hasta: '2026-11-14', canal: 'CARTA', modalidad: 'DELIVERY', categoria: 'Waffles' });
      const esperado = {
        gte: new Date('2026-11-14T05:00:00.000Z'),
        lte: new Date('2026-11-15T04:59:59.999Z'),
      };
      const donde = prisma.pedido.findMany.mock.calls[0][0].where;
      expect(donde.creado_en).toEqual(esperado);
      expect(donde.canal).toBe('CARTA');
      expect(donde.modalidad).toBe('DELIVERY');
      expect(prisma.reclamo.count).toHaveBeenCalledWith({ where: { creado_en: esperado } });
      const lineas = prisma.pedidoLinea.findMany.mock.calls[0][0].where;
      expect(lineas.producto).toEqual({ categoria: { nombre: 'Waffles' } });
      expect(lineas.pedido.canal).toBe('CARTA');
      expect(prisma.producto.count).toHaveBeenCalledWith({ where: { oculto: false, categoria: { nombre: 'Waffles' } } });
    });

    it('rechaza rangos invertidos o de más de 366 días', async () => {
      await expect(service.obtenerIndicadores({ desde: '2026-11-14', hasta: '2026-11-01' })).rejects.toMatchObject({ response: { codigo: 'RANGO_INVALIDO' } });
      await expect(service.obtenerIndicadores({ desde: '2025-01-01', hasta: '2026-11-01' })).rejects.toMatchObject({ response: { codigo: 'RANGO_MUY_GRANDE' } });
    });
  });

  describe('obtenerMapaEntregas', () => {
    it('devuelve puntos con coordenadas, zonas, radios y conteos fuera de cobertura', async () => {
      const mapa = await service.obtenerMapaEntregas({});
      expect(mapa.puntos.length).toBeGreaterThan(0);
      expect(mapa.zonas.length).toBe(5);
      expect(mapa.radios.length).toBe(4);
      expect(mapa.radios[0].etiqueta).toBe('500 m');
      expect(mapa.sede.nombre).toBe('Sede X');
      expect(mapa.zonas[0].poligono.length).toBe(3);
      expect(mapa.kpis).toHaveLength(4);
      expect(mapa.fueraCoberturaConteo).toBeGreaterThan(0);
    });
  });
});

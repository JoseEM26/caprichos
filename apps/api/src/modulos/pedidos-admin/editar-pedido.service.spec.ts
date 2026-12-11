// Evita cargar el módulo de impresión (arrastra paquetes de PDF/QR que no hacen falta aquí)
jest.mock('../impresion/impresion.service', () => ({ ImpresionService: class {} }));
jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
jest.mock('../stock/producto-controlado', () => ({ ajustarVentaProductos: jest.fn(async () => ({ agotados: [], saboresAgotados: [] })) }));
jest.mock('../stock/opcion-requiere', () => ({
  requisitosDeOpciones: jest.fn(async () => new Map()),
  lineasDeRequisitosOpcion: jest.fn(async () => []),
}));

import { ConflictException } from '@nestjs/common';
import { ajustarVentaProductos } from '../stock/producto-controlado';
import { lineasDeRequisitosOpcion } from '../stock/opcion-requiere';
import { PagoPlanService } from '../pedidos/pago-plan.service';
import { ajustarPlanAlTotal, EditarPedidoService } from './editar-pedido.service';

const usuario: any = { partyId: BigInt(9), rol: 'CAJERO' };

function fila(over: any = {}) {
  return {
    id: BigInt(1),
    pedido_id: BigInt(100),
    producto_id: BigInt(5),
    oferta_id: null,
    linea_combo_id: null,
    nombre: 'Café',
    tamano: null,
    cantidad: 2,
    precio_unit: 10,
    subtotal: 20,
    nota: null,
    nombres_persona: [],
    area_id: BigInt(3),
    es_cortesia: false,
    opcionesElegidas: [],
    sabores: [],
    lineasComboHijas: [],
    ...over,
  };
}

function pedidoBase(over: any = {}) {
  return {
    id: BigInt(100),
    codigo: 'CP-W100',
    version: 3,
    estado: 'COLA',
    canal: 'CAJA',
    modalidad: 'RECOGER',
    party_id: null,
    cliente_party_id: null,
    cliente_nombre: 'Ana',
    cliente_telefono: '987654321',
    pago_estado: 'PENDIENTE',
    pago_metodo: 'EFECTIVO',
    paga_con: null,
    cobro_mozo_en: null,
    cupon_id: null,
    cupon_emitido_id: null,
    puntos_canjeados: 0,
    salio_en: null,
    atendido_despacho_en: null,
    subtotal: 20,
    descuento: 0,
    envio: 0,
    total: 20,
    propina: 0,
    creado_en: new Date('2027-01-10T10:00:00Z'),
    entrega_direccion: null,
    entrega_referencia: null,
    entrega_lat: null,
    entrega_lng: null,
    entrega_origen: null,
    zona_id: null,
    lineas: [fila()],
    planPago: [],
    comandas: [],
    cobros: [],
    ...over,
  };
}

function montar(pedido: any, extra: { nuevas?: any[]; subtotalNuevo?: number; ventaNueva?: any[] } = {}) {
  const tx: any = {
    $queryRaw: jest.fn(async () => []),
    pedido: { findUnique: jest.fn(async () => pedido), update: jest.fn(async (a: any) => ({ ...pedido, version: pedido.version + 1, ...a.data, version2: 1 })) },
    pedidoLinea: { deleteMany: jest.fn(), findMany: jest.fn(async () => []), update: jest.fn() },
    pedidoLineaSabor: { deleteMany: jest.fn() },
    pedidoLineaOpcion: { deleteMany: jest.fn() },
    pedidoPagoPlan: { deleteMany: jest.fn(), createMany: jest.fn() },
    oferta: { updateMany: jest.fn() },
    comandaArea: { create: jest.fn(), update: jest.fn(), deleteMany: jest.fn() },
    pedidoEstadoHistorial: { create: jest.fn() },
  };
  // la versión que devuelve el update debe ser la nueva
  tx.pedido.update = jest.fn(async (a: any) => ({ ...pedido, version: pedido.version + 1 }));
  const prisma: any = {
    ...tx,
    $transaction: jest.fn(async (fn: any) => fn(tx)),
    pedido: { findUnique: jest.fn(async () => pedido), update: tx.pedido.update },
    producto: { findMany: jest.fn(async () => [{ id: BigInt(5), categoria_id: BigInt(1), no_suma_beneficios: false, tamanos: [] }]) },
    oferta: { findMany: jest.fn(async () => []) },
    voucherPago: { count: jest.fn(async () => 0) },
    parametro: { findUnique: jest.fn(async () => null) },
    person: { findUnique: jest.fn(async () => ({ nombres: 'Ana María' })) },
  };
  tx.pedido.findUnique = prisma.pedido.findUnique;
  const nuevas = extra.nuevas ?? [];
  const pedidos: any = {
    calcularLineasPedido: jest.fn(async () => ({ lineasCalculadas: nuevas, subtotalCalculado: extra.subtotalNuevo ?? 0 })),
    escribirLineasPedido: jest.fn(),
    ventaDeLineas: jest.fn(async () => extra.ventaNueva ?? []),
  };
  const ofertas: any = { calcularDescuentosParaPedido: jest.fn(async () => ({ descuentoTotal: 0, detalles: [], ofertaId: null })) };
  const zonas: any = { detectar: jest.fn() };
  const auditoria: any = { registrar: jest.fn() };
  const eventos: any = { emitirAdmin: jest.fn() };
  const servicio = new EditarPedidoService(prisma, pedidos, zonas, ofertas, new PagoPlanService(), auditoria, undefined, eventos);
  return { servicio, prisma, tx, pedidos, ofertas, auditoria, eventos };
}

const lineaNueva = (over: any = {}) => ({
  productoId: BigInt(6),
  ofertaId: null,
  categoriaId: BigInt(1),
  noSumaBeneficios: false,
  nombre: 'Torta',
  tamano: null,
  cantidad: 1,
  precioUnitario: 10,
  subtotal: 10,
  nota: null,
  nombresPersona: [],
  opciones: [],
  sabores: [],
  ...over,
});

describe('ajustarPlanAlTotal', () => {
  it('la diferencia la absorbe el efectivo', () => {
    const r = ajustarPlanAlTotal([{ medio: 'YAPE', monto: 10 }, { medio: 'EFECTIVO', monto: 10 }], 25);
    expect(r).toEqual([{ medio: 'YAPE', monto: 10 }, { medio: 'EFECTIVO', monto: 15 }]);
  });
  it('si el total baja, quita primero del efectivo y elimina el renglón en cero', () => {
    const r = ajustarPlanAlTotal([{ medio: 'YAPE', monto: 10 }, { medio: 'EFECTIVO', monto: 10 }], 8);
    expect(r).toEqual([{ medio: 'YAPE', monto: 8 }]);
  });
});

describe('EditarPedidoService.editar', () => {
  it('agrega una línea y recalcula subtotal, total y versión', async () => {
    const { servicio, tx } = montar(pedidoBase(), { nuevas: [lineaNueva()], subtotalNuevo: 10 });
    const r = await servicio.editar('100', {
      version: 3,
      lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any, { productoId: '6', cantidad: 1 } as any],
    }, usuario);
    expect(r.subtotal).toBe(30);
    expect(r.total).toBe(30);
    expect(r.totalAnterior).toBe(20);
    const datos = tx.pedido.update.mock.calls[0][0].data;
    expect(Number(datos.total)).toBe(30);
    expect(datos.version).toEqual({ increment: 1 });
    // la línea que no cambió no se toca
    expect(tx.pedidoLinea.deleteMany).not.toHaveBeenCalled();
  });

  it('con una línea de regalo (extras S/ 4): no entra a los descuentos, pero suma al subtotal y al total', async () => {
    const regalo = fila({ id: BigInt(2), producto_id: BigInt(7), nombre: 'Café regalo', cantidad: 1, subtotal: 4, precio_unit: 4, es_regalo: true });
    const { servicio, ofertas, tx } = montar(pedidoBase({ lineas: [fila(), regalo], subtotal: 24, total: 24 }), { nuevas: [lineaNueva()], subtotalNuevo: 10 });
    ofertas.calcularDescuentosParaPedido.mockResolvedValue({ descuentoTotal: 5, detalles: [], ofertaId: null });
    const r = await servicio.editar('100', {
      version: 3,
      lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any, { lineaId: '2', productoId: '7', cantidad: 1 } as any, { productoId: '6', cantidad: 1 } as any],
    }, usuario);
    const arg = ofertas.calcularDescuentosParaPedido.mock.calls[0][0];
    expect(arg.subtotal).toBe(30);
    expect(arg.lineas.map((l: any) => String(l.productoId))).not.toContain('7');
    // 20 + 10 de productos + 4 del regalo - 5 de descuento: el descuento se conserva y el regalo no desaparece
    expect(r.subtotal).toBe(34);
    expect(r.total).toBe(29);
    expect(Number(tx.pedido.update.mock.calls[0][0].data.subtotal)).toBe(34);
    expect(tx.pedidoLinea.deleteMany).not.toHaveBeenCalled();
  });

  describe('líneas de regalo', () => {
    const regalo = () => fila({ id: BigInt(2), producto_id: BigInt(7), nombre: 'Café regalo', cantidad: 1, subtotal: 0, precio_unit: 0, es_regalo: true, oferta_id: BigInt(88), nota: null });
    const base = () => pedidoBase({ lineas: [fila(), regalo()], subtotal: 20, total: 20 });
    const lineasDto = (reg: any) => [{ lineaId: '1', productoId: '5', cantidad: 2 } as any, { lineaId: '2', ofertaId: '88', productoId: '7', cantidad: 1, ...reg } as any];

    it('cambiar solo la nota del regalo no lo recalcula ni lo cobra: se conserva y solo se actualiza la nota', async () => {
      const { servicio, pedidos, tx } = montar(base());
      const r = await servicio.editar('100', { version: 3, lineas: lineasDto({ nota: 'sin azúcar' }) }, usuario);
      expect(pedidos.calcularLineasPedido).not.toHaveBeenCalled();
      expect(pedidos.escribirLineasPedido).not.toHaveBeenCalled();
      expect(tx.pedidoLinea.deleteMany).not.toHaveBeenCalled();
      expect(tx.pedidoLinea.update).toHaveBeenCalledWith({ where: { id: BigInt(2) }, data: { nota: 'sin azúcar' } });
      expect(r.total).toBe(20);
    });

    it('cambiar la cantidad del regalo: 400 REGALO_NO_EDITABLE (no se cobra a precio de lista)', async () => {
      const { servicio, pedidos } = montar(base());
      await expect(servicio.editar('100', { version: 3, lineas: lineasDto({ cantidad: 3 }) }, usuario)).rejects.toMatchObject({ response: { codigo: 'REGALO_NO_EDITABLE' } });
      expect(pedidos.calcularLineasPedido).not.toHaveBeenCalled();
    });

    it('cambiar el producto del regalo: 400 REGALO_NO_EDITABLE', async () => {
      const { servicio } = montar(base());
      await expect(servicio.editar('100', { version: 3, lineas: lineasDto({ productoId: '5' }) }, usuario)).rejects.toMatchObject({ response: { codigo: 'REGALO_NO_EDITABLE' } });
    });
  });

  describe('regalo que deja de cumplir su promo al editar', () => {
    const promo = (over: any = {}) => ({ id: BigInt(88), tipo: 'REGALO', lleva: null, compra_minima: 30, alcance_producto_id: null, alcance_categoria_ids: [], independiente: false, ...over });
    const regalo = () => fila({ id: BigInt(2), producto_id: BigInt(7), nombre: 'Café regalo', cantidad: 1, subtotal: 0, precio_unit: 0, es_regalo: true, oferta_id: BigInt(88) });
    const pedido32 = () => pedidoBase({ lineas: [fila({ cantidad: 2, subtotal: 32, precio_unit: 16 }), regalo()], subtotal: 32, total: 32 });
    const dto = (cantidad: number) => ({ version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad } as any, { lineaId: '2', ofertaId: '88', productoId: '7', cantidad: 1 } as any] });

    it('compra mínima 30, pedido de 32 que baja a 25: el regalo se quita, su stock vuelve, la promo recupera su uso y el total es 25', async () => {
      const { servicio, prisma, tx } = montar(pedido32());
      prisma.oferta.findMany.mockResolvedValue([promo()]);
      (ajustarVentaProductos as jest.Mock).mockClear();
      // el editor manda la línea 1 con otro precio resultante: se recalcula como línea nueva de 25
      const { pedidos } = { pedidos: (servicio as any).pedidos };
      pedidos.calcularLineasPedido.mockResolvedValue({ lineasCalculadas: [lineaNueva({ subtotal: 25, precioUnitario: 25 })], subtotalCalculado: 25 });
      const r = await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 3 } as any, { lineaId: '2', ofertaId: '88', productoId: '7', cantidad: 1 } as any] }, usuario);
      expect(r.total).toBe(25);
      expect(tx.pedidoLinea.deleteMany).toHaveBeenCalledWith({ where: { id: { in: [BigInt(1), BigInt(2)] } } });
      const venta = (ajustarVentaProductos as jest.Mock).mock.calls[0][2];
      expect(venta.map((v: any) => String(v.productoId))).toContain('7');
      expect(tx.oferta.updateMany).toHaveBeenCalledWith({ where: { id: BigInt(88), usos_actuales: { gt: 0 } }, data: { usos_actuales: { decrement: 1 } } });
    });

    it('sigue en 31 (>= 30): el regalo se queda y no se toca el uso', async () => {
      const { servicio, prisma, tx, pedidos } = montar(pedido32());
      prisma.oferta.findMany.mockResolvedValue([promo()]);
      pedidos.calcularLineasPedido.mockResolvedValue({ lineasCalculadas: [lineaNueva({ subtotal: 31 })], subtotalCalculado: 31 });
      const r = await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 3 } as any, { lineaId: '2', ofertaId: '88', productoId: '7', cantidad: 1 } as any] }, usuario);
      expect(r.total).toBe(31);
      expect(tx.pedidoLinea.deleteMany).toHaveBeenCalledTimes(2);
      expect(tx.pedidoLinea.deleteMany).not.toHaveBeenCalledWith({ where: { id: { in: expect.arrayContaining([BigInt(2)]) } } });
      expect(tx.oferta.updateMany).not.toHaveBeenCalled();
    });

    it('pedido sin regalo: no consulta promos ni cambia nada', async () => {
      const { servicio, prisma } = montar(pedidoBase());
      prisma.oferta.findMany.mockClear();
      await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any] }, usuario);
      expect(prisma.oferta.findMany).not.toHaveBeenCalled();
    });

    it('regalo por producto: al quitar ese producto el regalo se quita; si el producto sigue, se queda', async () => {
      const promoProd = promo({ compra_minima: null, lleva: 1, alcance_producto_id: BigInt(5) });
      const base = () => pedidoBase({ lineas: [fila(), fila({ id: BigInt(3), producto_id: BigInt(6), nombre: 'Torta', cantidad: 1, subtotal: 10, precio_unit: 10 }), regalo()], subtotal: 30, total: 30 });
      const lineas = (con5: boolean) => [
        ...(con5 ? [{ lineaId: '1', productoId: '5', cantidad: 2 } as any] : []),
        { lineaId: '3', productoId: '6', cantidad: 1 } as any,
        { lineaId: '2', ofertaId: '88', productoId: '7', cantidad: 1 } as any,
      ];
      const sin = montar(base());
      sin.prisma.oferta.findMany.mockResolvedValue([promoProd]);
      const r1 = await sin.servicio.editar('100', { version: 3, lineas: lineas(false) }, usuario);
      expect(r1.total).toBe(10);
      expect(sin.tx.oferta.updateMany).toHaveBeenCalledTimes(1);
      const con = montar(base());
      con.prisma.oferta.findMany.mockResolvedValue([promoProd]);
      const r2 = await con.servicio.editar('100', { version: 3, lineas: lineas(true) }, usuario);
      expect(r2.total).toBe(30);
      expect(con.tx.oferta.updateMany).not.toHaveBeenCalled();
    });
  });

  it('quitar una línea con requisitos de opción pide la reversa sin validar saldo (no se pierde su stock)', async () => {
    const conOpcion = fila({ id: BigInt(2), producto_id: BigInt(7), nombre: 'Pan', cantidad: 1, subtotal: 5, precio_unit: 5, opcionesElegidas: [{ opcion_id: BigInt(300) }] });
    const { servicio } = montar(pedidoBase({ lineas: [fila(), conOpcion], subtotal: 25, total: 25 }));
    await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any] }, usuario);
    expect(lineasDeRequisitosOpcion).toHaveBeenCalledWith(expect.anything(), expect.any(Array), { reversa: true });
  });

  it('quita una línea: devuelve su stock y baja el total', async () => {
    const { servicio, tx } = montar(pedidoBase({ lineas: [fila(), fila({ id: BigInt(2), producto_id: BigInt(7), nombre: 'Pan', cantidad: 1, subtotal: 5, precio_unit: 5 })], subtotal: 25, total: 25 }));
    const r = await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any] }, usuario);
    expect(r.total).toBe(20);
    const [, , quitar, agregar] = (ajustarVentaProductos as jest.Mock).mock.calls.at(-1);
    expect(quitar).toEqual([expect.objectContaining({ productoId: BigInt(7), cantidad: 1 })]);
    expect(agregar).toEqual([]);
    expect(tx.pedidoLinea.deleteMany).toHaveBeenCalled();
  });

  it('cambiar la cantidad rehace la línea: devuelve lo anterior y descuenta lo nuevo', async () => {
    const nueva = lineaNueva({ productoId: BigInt(5), nombre: 'Café', cantidad: 3, subtotal: 30 });
    const { servicio, pedidos } = montar(pedidoBase(), { nuevas: [nueva], subtotalNuevo: 30, ventaNueva: [{ productoId: BigInt(5), cantidad: 3 }] });
    const r = await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 3 } as any] }, usuario);
    expect(r.total).toBe(30);
    expect(pedidos.escribirLineasPedido).toHaveBeenCalledTimes(1);
    const [, , quitar, agregar] = (ajustarVentaProductos as jest.Mock).mock.calls.at(-1);
    expect(quitar).toEqual([expect.objectContaining({ productoId: BigInt(5), cantidad: 2 })]);
    expect(agregar).toEqual([{ productoId: BigInt(5), cantidad: 3 }]);
  });

  it('en mesa, marcar una línea para llevar la rehace y queda en la auditoría como cambio', async () => {
    const nueva = lineaNueva({ productoId: BigInt(5), nombre: 'Café', cantidad: 2, subtotal: 20, paraLlevar: true });
    const { servicio, pedidos, auditoria } = montar(pedidoBase({ modalidad: 'MESA' }), { nuevas: [nueva], subtotalNuevo: 20, ventaNueva: [{ productoId: BigInt(5), cantidad: 2 }] });
    await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2, paraLlevar: true } as any] }, usuario);
    expect(pedidos.escribirLineasPedido).toHaveBeenCalledTimes(1);
    const registro = auditoria.registrar.mock.calls[0][0];
    expect(registro.despues.cambios).toEqual(expect.arrayContaining([expect.objectContaining({ tipo: 'LINEA_CAMBIADA', antes: expect.objectContaining({ paraLlevar: false }), despues: expect.objectContaining({ paraLlevar: true }) })]));
  });

  it('en mesa, sin tocar el para llevar la línea se conserva (no se reescribe)', async () => {
    const { servicio, pedidos } = montar(pedidoBase({ modalidad: 'MESA' }));
    await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any] }, usuario);
    expect(pedidos.escribirLineasPedido).not.toHaveBeenCalled();
  });

  it('409 PEDIDO_MODIFICADO si la versión que vio ya cambió', async () => {
    const { servicio, tx } = montar(pedidoBase({ version: 4 }));
    await expect(servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any] }, usuario)).rejects.toMatchObject({
      response: expect.objectContaining({ codigo: 'PEDIDO_MODIFICADO', version: 4 }),
    });
    expect(tx.pedido.update).not.toHaveBeenCalled();
  });

  it.each([
    ['ENTREGADO', { estado: 'ENTREGADO' }],
    ['ANULADO', { estado: 'ANULADO' }],
    ['pagado', { pago_estado: 'PAGADO' }],
    ['con cobro vigente', { cobros: [{ id: BigInt(1) }] }],
    ['cobrado por el mozo', { cobro_mozo_en: new Date() }],
    ['con cupón', { cupon_id: BigInt(1) }],
    ['con cortesía', { lineas: [fila({ es_cortesia: true })] }],
  ])('bloquea la edición de un pedido %s con mensaje claro', async (_n, over) => {
    const { servicio, tx } = montar(pedidoBase(over as any));
    await expect(servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any] }, usuario)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.pedido.update).not.toHaveBeenCalled();
  });

  it('permite editar en PREPARANDO y LISTO', async () => {
    for (const estado of ['PREPARANDO', 'LISTO']) {
      const { servicio } = montar(pedidoBase({ estado }));
      await expect(servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any] }, usuario)).resolves.toMatchObject({ id: '100' });
    }
  });

  it('LISTO con una línea nueva sin preparar vuelve a PREPARANDO', async () => {
    const { servicio, tx } = montar(pedidoBase({ estado: 'LISTO', comandas: [{ area_id: BigInt(3), estado: 'DESPEJADA' }] }), { nuevas: [lineaNueva()], subtotalNuevo: 10 });
    tx.pedidoLinea.findMany.mockResolvedValue([{ id: BigInt(1), cantidad: 2, listas: 2, area_id: BigInt(3), producto: null }, { id: BigInt(9), cantidad: 1, listas: 0, area_id: BigInt(3), producto: null }]);
    const r = await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any, { productoId: '6', cantidad: 1 } as any] }, usuario);
    expect(r.estado).toBe('PREPARANDO');
    expect(tx.comandaArea.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estado: 'EN_COCINA' }) }));
  });

  it('conserva el descuento del personal: se recalcula con las líneas nuevas y queda en el detalle', async () => {
    const { servicio, tx } = montar(
      pedidoBase({ descuento: 5, total: 15, descuento_detalle: [{ tipo: 'PERSONAL', nombre: 'Descuento del personal 25%', descuentoTipo: 'PORCENTAJE', descuentoValor: 25, montoDescontado: 5 }] }),
      { nuevas: [lineaNueva()], subtotalNuevo: 10 },
    );
    const r = await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any, { productoId: '6', cantidad: 1 } as any] }, usuario);
    const datos = tx.pedido.update.mock.calls[0][0].data;
    expect(Number(datos.descuento)).toBe(7.5);
    expect(r.total).toBe(22.5);
    expect(datos.descuento_detalle).toEqual([expect.objectContaining({ tipo: 'PERSONAL', montoDescontado: 7.5 })]);
  });

  it('409 ADELANTO_MAYOR_AL_TOTAL si el nuevo total no supera el adelanto ya cobrado', async () => {
    const { servicio, tx } = montar(
      pedidoBase({ lineas: [fila(), fila({ id: BigInt(2), producto_id: BigInt(7), nombre: 'Pan', cantidad: 1, subtotal: 5, precio_unit: 5 })], subtotal: 25, total: 25, adelanto_total: 20 }),
    );
    await expect(
      servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any] }, usuario),
    ).rejects.toMatchObject({ response: { codigo: 'ADELANTO_MAYOR_AL_TOTAL' } });
    expect(tx.pedido.update).not.toHaveBeenCalled();
  });

  it('ajusta el plan de pago al nuevo total', async () => {
    const { servicio, tx } = montar(
      pedidoBase({ planPago: [{ medio: 'YAPE', monto: 10 }, { medio: 'EFECTIVO', monto: 10 }], paga_con: 10 }),
      { nuevas: [lineaNueva()], subtotalNuevo: 10 },
    );
    await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any, { productoId: '6', cantidad: 1 } as any] }, usuario);
    expect(tx.pedidoPagoPlan.deleteMany).toHaveBeenCalled();
    expect(tx.pedidoPagoPlan.createMany.mock.calls[0][0].data.map((f: any) => [f.medio, Number(f.monto)])).toEqual([['YAPE', 10], ['EFECTIVO', 20]]);
    // «paga con» 10 ya no alcanza para el efectivo de 20
    expect(tx.pedido.update.mock.calls[0][0].data.paga_con).toBeNull();
  });

  it('audita quién, antes y después por línea y por dato', async () => {
    const { servicio, auditoria, tx } = montar(pedidoBase(), { nuevas: [lineaNueva()], subtotalNuevo: 10 });
    const r = await servicio.editar('100', {
      version: 3,
      cliente: { nombre: 'Ana Pérez', telefono: '987654321' },
      lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any, { productoId: '6', cantidad: 1 } as any],
    }, usuario, '1.2.3.4');
    const [registro, db] = auditoria.registrar.mock.calls[0];
    expect(db).toBe(tx);
    expect(registro).toMatchObject({ modulo: 'pedidos', accion: 'EDITAR_PEDIDO', entidad: 'pedido', entidadId: BigInt(100), partyId: BigInt(9), ip: '1.2.3.4' });
    expect(registro.antes.total).toBe(20);
    expect(registro.despues.total).toBe(30);
    expect(registro.despues.cambios).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tipo: 'LINEA_AGREGADA' }),
        expect.objectContaining({ tipo: 'DATO', campo: 'Nombre', antes: 'Ana', despues: 'Ana Pérez' }),
      ]),
    );
    expect(r.cambios).toEqual(expect.arrayContaining(['Agregó 1 × Torta']));
    expect(tx.pedidoEstadoHistorial.create.mock.calls[0][0].data.motivo).toContain('Pedido editado');
  });

  it('avisa por socket a Caja, Mozo, Cocina y Despacho (pedido:editado) y libera «editando»', async () => {
    const { servicio, eventos } = montar(pedidoBase());
    await servicio.editar('100', { version: 3, lineas: [{ lineaId: '1', productoId: '5', cantidad: 2 } as any] }, usuario);
    const nombres = eventos.emitirAdmin.mock.calls.map((c: any[]) => c[0]);
    expect(nombres).toContain('pedido:editado');
    expect(eventos.emitirAdmin).toHaveBeenCalledWith('pedido:editando', expect.objectContaining({ id: '100', activo: false }));
  });
});

describe('EditarPedidoService presencia', () => {
  it('«editando» se anuncia y el otro usuario lo ve al abrir el editor', async () => {
    const { servicio, eventos } = montar(pedidoBase());
    await servicio.marcarEditando('100', true, usuario);
    expect(eventos.emitirAdmin).toHaveBeenCalledWith('pedido:editando', expect.objectContaining({ id: '100', activo: true, nombre: 'Ana' }));
    const visto = await servicio.obtenerParaEditar('100', { partyId: BigInt(10), rol: 'MOZO' } as any);
    expect(visto.editandoPor).toEqual({ partyId: '9', nombre: 'Ana' });
    // quien lo abrió no se ve a sí mismo
    const propio = await servicio.obtenerParaEditar('100', usuario);
    expect(propio.editandoPor).toBeNull();
  });
});

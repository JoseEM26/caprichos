// El gateway importa @nestjs/jwt (ESM): en las pruebas basta con un doble
jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
// party-puntos.service importa clientes.service (@nestjs/jwt, ESM): en las pruebas basta con un doble
jest.mock('../clientes/party-puntos.service', () => ({ PartyPuntosService: class {} }));
// Las promos REGALO vigentes se fijan en cada prueba; lo demás de regalo-compra es real
jest.mock('../stock/producto-controlado', () => ({ ...jest.requireActual('../stock/producto-controlado'), quedanProductos: jest.fn().mockResolvedValue(new Map()) }));
jest.mock('../ofertas/regalo-compra', () => ({
  ...jest.requireActual('../ofertas/regalo-compra'),
  regalosDisponibles: jest.fn(),
}));
import { BadRequestException } from '@nestjs/common';
import { PedidosService } from './pedidos.service';
import { PagoPlanService } from './pago-plan.service';
import { regalosDisponibles } from '../ofertas/regalo-compra';
import { quedanProductos } from '../stock/producto-controlado';

const regalosMock = regalosDisponibles as jest.Mock;

const BEBIDA_12 = 401n;
const BEBIDA_16 = 402n;

// Frappé (bebida, con tamaños, grupo obligatorio de leche con una opción con precio extra)
const productoFrappe = {
  id: 40n,
  nombre: 'Frappé Moka',
  precio: 0,
  oculto: false,
  agotado_hasta: null,
  categoria_id: 3n,
  no_suma_beneficios: false,
  sabores: [],
  ofertasAlcance: [],
  categoria: { id: 3n, nombre: 'FRAPPES', area_id: 1n, area: { id: 1n, nombre: 'Barra', tipo: 'BEBIDA' } },
  tamanos: [
    { id: BEBIDA_16, producto_id: 40n, tamano_valor_id: 2n, precio: 16, unidades: 1, tamano_valor: { id: 2n, nombre: '16 oz' } },
    { id: BEBIDA_12, producto_id: 40n, tamano_valor_id: 1n, precio: 12, unidades: 1, tamano_valor: { id: 1n, nombre: '12 oz' } },
  ],
  grupos: [
    {
      grupo_id: 20n,
      grupo: {
        id: 20n,
        nombre: 'Tipo de Leche',
        obligatorio: true,
        minimo: 1,
        maximo: 1,
        activo: true,
        opciones: [
          { id: 200n, grupo_id: 20n, precio_extra: 2, activo: true, agotado_hasta: null, valor: { nombre: 'Leche de Almendras' } },
          { id: 201n, grupo_id: 20n, precio_extra: 0, activo: true, agotado_hasta: null, valor: { nombre: 'Leche entera' } },
        ],
      },
    },
  ],
};

// Dona simple: sin tamaños, sin grupos, no es bebida (no exige nombre de vaso)
const productoDona = {
  id: 41n,
  nombre: 'Dona glaseada',
  precio: 4,
  oculto: false,
  agotado_hasta: null,
  categoria_id: 5n,
  no_suma_beneficios: false,
  sabores: [],
  ofertasAlcance: [],
  categoria: { id: 5n, nombre: 'DONAS', area_id: 2n, area: { id: 2n, nombre: 'Vitrina', tipo: 'PRODUCTO' } },
  tamanos: [],
  grupos: [],
};

const oferta = {
  id: 10n,
  nombre: 'Frappé gratis',
  tipo: 'REGALO',
  regalo_cantidad: 1,
  regalo_producto_ids: [40n],
  regalo_categoria_ids: [],
};

describe('Regalo con detalles (tamaño, opciones, vaso, nota)', () => {
  let service: PedidosService;
  let productos: any[];
  let regaloDelPedido: (lineas: any[], subtotal: number, canal: string, modalidad: string | undefined, elegido?: any, origen?: any) => Promise<any>;

  const prismaMock = {
    producto: { findMany: jest.fn(async ({ where }) => productos.filter((p) => where.id.in.includes(p.id))) },
    opcionRequiere: { findMany: jest.fn().mockResolvedValue([]) },
    stockSabor: { findMany: jest.fn().mockResolvedValue([]) },
  };

  beforeEach(() => {
    productos = [productoFrappe, productoDona];
    regalosMock.mockReset();
    prismaMock.stockSabor.findMany.mockReset().mockResolvedValue([]);
    (quedanProductos as jest.Mock).mockReset().mockResolvedValue(new Map());
    regalosMock.mockResolvedValue([{ oferta, cumple: true }]);
    const stub = (o: any) => o;
    service = new PedidosService(
      prismaMock as any,
      stub({}),
      stub({}),
      stub({ emitirAdmin: () => undefined }),
      stub({}),
      new PagoPlanService(),
    );
    regaloDelPedido = (service as any).regaloDelPedido.bind(service);
  });

  const origen = { canal: 'CARTA' } as any;

  it('regalo con tamaño, opciones, vaso y nota: el producto sale a S/ 0 y solo se cobra el extra de la leche con costo', async () => {
    const linea = await regaloDelPedido([], 0, 'CARTA', 'MESA', {
      ofertaId: '10',
      productoId: '40',
      tamanoId: String(BEBIDA_12),
      opciones: [200],
      personas: ['Ana'],
      nota: 'sin hielo',
    }, origen);

    expect(linea.oferta.id).toBe(10n);
    expect(linea.linea).toMatchObject({
      productoId: 40n,
      regaloOfertaId: 10n,
      esRegalo: true,
      precioUnitario: 2,
      subtotal: 2,
      cantidad: 1,
      tamano: '12 oz',
      nombresPersona: ['Ana'],
      areaId: 1n,
    });
    expect(linea.linea.opciones).toEqual([
      expect.objectContaining({ id: 200n, nombre: 'Leche de Almendras', precio_extra: 2, grupo_nombre: 'Tipo de Leche' }),
    ]);
    expect(linea.linea.nota).toBe('Regalo: Frappé gratis · sin hielo');
  });

  it('un grupo obligatorio del producto regalado que falta se rechaza con el mismo error que en una línea normal', async () => {
    const error = await regaloDelPedido([], 0, 'CARTA', 'MESA', { ofertaId: '10', productoId: '40', personas: ['Ana'] }, origen).catch((e) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toMatchObject({ codigo: 'OPCIONES_INVALIDAS', mensaje: 'El grupo Tipo de Leche es obligatorio' });
  });

  it('regalo automático sin detalles (Caja, Mozo, WhatsApp) de una bebida con grupo obligatorio: no se da, pero no tumba el pedido', async () => {
    const r = await regaloDelPedido([], 0, 'CAJA', 'MESA', undefined, { canal: 'CAJA' } as any);
    expect(r).toBeNull();
  });

  it('bebida regalada sin nombre de vaso y sin grupo obligatorio: se entrega con «Regalo» como nombre del vaso', async () => {
    productos = [{ ...productoFrappe, grupos: [] } as any];
    const r = await regaloDelPedido([], 0, 'CARTA', 'MESA', { ofertaId: '10', productoId: '40' }, origen);
    expect(r.linea).toMatchObject({ esRegalo: true, precioUnitario: 0, nombresPersona: ['Regalo'] });
  });

  it('regalo automático de un producto que controla stock sin saldo suficiente: no se da y no tumba el pedido', async () => {
    productos = [productoDona];
    regalosMock.mockResolvedValue([{ oferta: { ...oferta, regalo_producto_ids: [41n] }, cumple: true }]);
    (quedanProductos as jest.Mock).mockResolvedValueOnce(new Map([['41', 0]]));
    await expect(regaloDelPedido([], 0, 'CAJA', 'MESA', undefined, { canal: 'CAJA' } as any)).resolves.toBeNull();
  });

  it('con saldo suficiente (contando lo ya pedido del mismo producto) el regalo sí se da', async () => {
    productos = [productoDona];
    regalosMock.mockResolvedValue([{ oferta: { ...oferta, regalo_producto_ids: [41n] }, cumple: true }]);
    (quedanProductos as jest.Mock).mockResolvedValueOnce(new Map([['41', 7]]));
    const r = await regaloDelPedido([{ productoId: 41n, cantidad: 6, sabores: [] }], 0, 'CAJA', 'MESA', undefined, { canal: 'CAJA' } as any);
    expect(r.linea).toMatchObject({ esRegalo: true, precioUnitario: 0 });
    (quedanProductos as jest.Mock).mockResolvedValueOnce(new Map([['41', 6]]));
    await expect(regaloDelPedido([{ productoId: 41n, cantidad: 6, sabores: [] }], 0, 'CAJA', 'MESA', undefined, { canal: 'CAJA' } as any)).resolves.toBeNull();
  });

  it('producto por sabor: el saldo sale de stock_sabor (la tabla por producto lee 0) y el regalo se da o no según ese saldo', async () => {
    productos = [{ ...productoDona, controla_stock: true, sabores: [{ id: 501n, activo: true }, { id: 502n, activo: true }] } as any];
    regalosMock.mockResolvedValue([{ oferta: { ...oferta, regalo_producto_ids: [41n] }, cumple: true }]);
    (quedanProductos as jest.Mock).mockResolvedValue(new Map([['41', 0]])); // lo que leía el guard viejo
    // Saldo 3 (2 + 1): sin nada pedido el regalo cabe
    prismaMock.stockSabor.findMany.mockResolvedValueOnce([{ cantidad: 2 }, { cantidad: 1 }]);
    const validar = jest.spyOn(service as any, 'validarLineaPedido').mockResolvedValue({ productoId: 41n, cantidad: 1, precioUnitario: 0, subtotal: 0, opciones: [], sabores: [], nombresPersona: [] });
    const r = await regaloDelPedido([], 0, 'CAJA', 'MESA', undefined, { canal: 'CAJA' } as any);
    expect(prismaMock.stockSabor.findMany).toHaveBeenCalled();
    expect(validar).toHaveBeenCalled(); // llegó a armar el regalo: el guard no lo cortó por leer 0
    expect(r).not.toBeNull();
    // 3 pedidas + 1 de regalo > 3: no se da
    prismaMock.stockSabor.findMany.mockResolvedValueOnce([{ cantidad: 2 }, { cantidad: 1 }]);
    await expect(regaloDelPedido([{ productoId: 41n, cantidad: 3, sabores: [] }], 0, 'CAJA', 'MESA', undefined, { canal: 'CAJA' } as any)).resolves.toBeNull();
  });

  it('cuenta las unidades del tamaño como el descuento real: 1 media docena (6) + regalo cabe en 7, no en 6', async () => {
    productos = [productoDona];
    regalosMock.mockResolvedValue([{ oferta: { ...oferta, regalo_producto_ids: [41n] }, cumple: true }]);
    const linea = { productoId: 41n, cantidad: 1, unidadesTamano: 6, sabores: [] };
    (quedanProductos as jest.Mock).mockResolvedValueOnce(new Map([['41', 7]]));
    const r = await regaloDelPedido([linea], 0, 'CAJA', 'MESA', undefined, { canal: 'CAJA' } as any);
    expect(r.linea).toMatchObject({ esRegalo: true });
    (quedanProductos as jest.Mock).mockResolvedValueOnce(new Map([['41', 6]]));
    await expect(regaloDelPedido([linea], 0, 'CAJA', 'MESA', undefined, { canal: 'CAJA' } as any)).resolves.toBeNull();
  });

  it('el mismo regalo automático con el producto agotado tampoco tumba el pedido', async () => {
    productos = [{ ...productoDona, agotado_hasta: new Date(Date.now() + 3600_000) } as any];
    regalosMock.mockResolvedValue([{ oferta: { ...oferta, regalo_producto_ids: [41n] }, cumple: true }]);
    await expect(regaloDelPedido([], 0, 'CAJA', 'MESA', undefined, { canal: 'CAJA' } as any)).resolves.toBeNull();
  });

  it('un tamaño que no es el más pequeño se rechaza (REGALO_TAMANO_NO_PERMITIDO)', async () => {
    const error = await regaloDelPedido([], 0, 'CARTA', 'MESA', {
      ofertaId: '10',
      productoId: '40',
      tamanoId: String(BEBIDA_16),
      opciones: [201],
      personas: ['Ana'],
    }, origen).catch((e) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toMatchObject({
      codigo: 'REGALO_TAMANO_NO_PERMITIDO',
      mensaje: 'El regalo solo incluye la presentación más pequeña',
    });
  });

  it('sin tamaño elegido, el regalo usa la presentación más barata', async () => {
    const linea = await regaloDelPedido([], 0, 'CARTA', 'MESA', {
      ofertaId: '10',
      productoId: '40',
      opciones: [201],
      personas: ['Ana'],
    }, origen);
    expect(linea.linea.tamano).toBe('12 oz');
    expect(linea.linea.tamanoValorId).toBe(1n);
    expect(linea.linea.precioUnitario).toBe(0);
  });

  it('presentación fija de la promo: sin tamaño elegido da esa; otra se rechaza', async () => {
    regalosMock.mockResolvedValue([{ oferta: { ...oferta, regalo_tamano_valor_id: 2n }, cumple: true }]);
    const ok = await regaloDelPedido([], 0, 'CARTA', 'MESA', { ofertaId: '10', productoId: '40', opciones: [201], personas: ['Ana'] }, origen);
    expect(ok.linea.tamano).toBe('16 oz');
    const error = await regaloDelPedido([], 0, 'CARTA', 'MESA', { ofertaId: '10', productoId: '40', tamanoId: String(BEBIDA_12), opciones: [201], personas: ['Ana'] }, origen).catch((e) => e);
    expect(error.getResponse()).toMatchObject({ codigo: 'REGALO_TAMANO_NO_PERMITIDO' });
  });

  it('tamaño libre: el cliente puede elegir cualquier presentación y sigue a S/ 0', async () => {
    regalosMock.mockResolvedValue([{ oferta: { ...oferta, regalo_tamano_libre: true }, cumple: true }]);
    const linea = await regaloDelPedido([], 0, 'CARTA', 'MESA', { ofertaId: '10', productoId: '40', tamanoId: String(BEBIDA_16), opciones: [201], personas: ['Ana'] }, origen);
    expect(linea.linea.tamano).toBe('16 oz');
    expect(linea.linea.precioUnitario).toBe(0);
  });

  it('sin campos nuevos funciona como antes: regalo a S/ 0 con la nota de la promo', async () => {
    productos = [productoDona];
    regalosMock.mockResolvedValue([{ oferta: { ...oferta, regalo_producto_ids: [41n] }, cumple: true }]);
    const linea = await regaloDelPedido([], 0, 'CARTA', 'MESA', { ofertaId: '10', productoId: '41' }, origen);
    expect(linea.linea).toMatchObject({
      productoId: 41n,
      esRegalo: true,
      precioUnitario: 0,
      subtotal: 0,
      cantidad: 1,
      tamano: null,
      nombresPersona: [],
      opciones: [],
      nota: 'Regalo: Frappé gratis',
    });
  });

  it('si el producto elegido no es el que se regala, cae al primero y sus detalles se ignoran', async () => {
    productos = [productoDona, productoFrappe];
    regalosMock.mockResolvedValue([{ oferta: { ...oferta, regalo_producto_ids: [41n, 40n] }, cumple: true }]);
    const linea = await regaloDelPedido([], 0, 'CARTA', 'MESA', {
      ofertaId: '10',
      productoId: '99',
      tamanoId: String(BEBIDA_16),
      opciones: [200],
      personas: ['Ana'],
      nota: 'x',
    }, origen);
    expect(linea.linea.productoId).toBe(41n);
    expect(linea.linea.opciones).toEqual([]);
    expect(linea.linea.nombresPersona).toEqual([]);
    expect(linea.linea.nota).toBe('Regalo: Frappé gratis');
  });

  it('una línea normal sigue cobrando su precio y sus extras (regresión de la extracción)', async () => {
    const { lineasCalculadas, subtotalCalculado } = await service.calcularLineasPedido(
      [{ productoId: '40', tamanoId: String(BEBIDA_12), cantidad: 1, opciones: [200], personas: ['Ana'] } as any],
      null,
      origen,
      'MESA',
    );
    expect(subtotalCalculado).toBe(14);
    expect(lineasCalculadas[0]).toMatchObject({ precioUnitario: 14, subtotal: 14, nombresPersona: ['Ana'] });
  });
});

describe('Varios paquetes de una promo independiente: un regalo por paquete', () => {
  let service: PedidosService;
  const prismaMock = {
    producto: { findMany: jest.fn(async ({ where }) => [productoDona].filter((p) => where.id.in.includes(p.id))) },
    opcionRequiere: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const independiente = { id: 10n, nombre: 'Dona de regalo', tipo: 'REGALO', regalo_cantidad: 1, regalo_producto_ids: [41n], regalo_categoria_ids: [], independiente: true, lleva: 2 };
  const paquete = (cantidad: number) => ({ productoId: 41n, cantidad, ofertaMarcaId: 10n, subtotal: cantidad * 4 });
  const elegido = { ofertaId: '10', productoId: '41' };

  beforeEach(() => {
    regalosMock.mockReset();
    regalosMock.mockResolvedValue([{ oferta: independiente, cumple: true }]);
    const stub = (o: any) => o;
    service = new PedidosService(prismaMock as any, stub({}), stub({}), stub({ emitirAdmin: () => undefined }), stub({}), new PagoPlanService());
  });
  const regalos = (lineas: any[], dto: any) => (service as any).regalosDelPedido(lineas, 16, 'CARTA', 'MESA', dto, { canal: 'CARTA' });

  it('2 paquetes (4 unidades) con 2 regalos elegidos: 2 líneas de regalo a S/ 0', async () => {
    const r = await regalos([paquete(2), paquete(2)], { regalosElegidos: [elegido, elegido] });
    expect(r).toHaveLength(2);
    expect(r.every((x: any) => x.linea.esRegalo && x.linea.regaloOfertaId === 10n)).toBe(true);
  });

  it('un paquete sin su regalo elegido no recibe regalo, y 1 paquete solo da 1', async () => {
    expect(await regalos([paquete(2), paquete(2)], { regalosElegidos: [elegido] })).toHaveLength(1);
    expect(await regalos([paquete(2)], { regalosElegidos: [elegido, elegido] })).toHaveLength(1);
  });

  it('el campo viejo regaloElegido sigue valiendo para un paquete', async () => {
    expect(await regalos([paquete(2)], { regaloElegido: elegido })).toHaveLength(1);
  });

  it('unidades sueltas (sin marca de la promo) no dan regalo extra', async () => {
    const r = await regalos([paquete(2), { productoId: 41n, cantidad: 2, ofertaMarcaId: null, subtotal: 8 }], { regalosElegidos: [elegido, elegido] });
    expect(r).toHaveLength(1);
  });

  it('una promo no marcada como independiente también da un regalo por paquete cuando la carta marca las líneas', async () => {
    regalosMock.mockResolvedValue([{ oferta: { ...independiente, independiente: false }, cumple: true }]);
    const r = await regalos([paquete(2), paquete(2)], { regalosElegidos: [elegido, elegido] });
    expect(r).toHaveLength(2);
  });

  it('sin líneas marcadas, la promo no independiente da su regalo automático (Caja, Mozo, WhatsApp) y solo uno', async () => {
    regalosMock.mockResolvedValue([{ oferta: { ...independiente, independiente: false }, cumple: true }]);
    const r = await regalos([{ productoId: 41n, cantidad: 4, ofertaMarcaId: null, subtotal: 16 }], { regalosElegidos: [elegido, elegido] });
    expect(r).toHaveLength(1);
  });
});

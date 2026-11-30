import { calcularEnvioDelivery } from './envio-gratis-promo';
import { incluyeEnvioGratisPorOferta, productoRegaloElegido, regalosDisponibles } from './regalo-compra';

// Miércoles 4 de noviembre de 2026. Lima es UTC-5 sin horario de verano.
const LIMA_21H59 = new Date('2026-11-05T02:59:00.000Z'); // 21:59: aún vale (hora_hasta 22:00 exclusiva)
const LIMA_22H00 = new Date('2026-11-05T03:00:00.000Z'); // 22:00: ya no vale
const DONAS = 5n;

function base(extra: Record<string, unknown> = {}) {
  return {
    id: 1n,
    nombre: 'Oferta de prueba',
    activo: true,
    orden: 0,
    dias: [] as number[],
    hora_desde: null,
    hora_hasta: null,
    fecha_desde: null,
    fecha_hasta: null,
    canales: ['CARTA', 'CAJA', 'MOZO', 'BOT'],
    modalidades: [] as string[],
    limite_usos: null,
    usos_actuales: 0,
    ...extra,
  };
}

/** REGALO «compra 6 donas y lleva 1 bebida», con envío gratis, hasta las 22:00. */
function regalo(extra: Record<string, unknown> = {}) {
  return base({
    id: 10n,
    nombre: 'Compra 6 donas y lleva bebida',
    tipo: 'REGALO',
    hora_hasta: new Date('1970-01-01T22:00:00.000Z'),
    lleva: 6,
    compra_minima: null,
    alcance_producto_id: null,
    alcance_categoria_id: DONAS,
    alcance_categoria_ids: [DONAS],
    regalo_producto_ids: [30n, 31n],
    regalo_cantidad: 1,
    incluye_envio_gratis: true,
    ...extra,
  });
}

function combo(extra: Record<string, unknown> = {}) {
  return base({ id: 20n, nombre: 'Combo familiar', tipo: 'COMBO', incluye_envio_gratis: true, ...extra });
}

/** Simula el where de Prisma que usan las funciones (igualdad, `in` y tipo/activo). */
function fakePrisma(ofertas: any[]) {
  const coincide = (o: any, where: any) =>
    Object.entries(where).every(([k, v]: [string, any]) => {
      if (k === 'id') return v.in.some((x: bigint) => x === o.id);
      if (k === 'tipo') return v.in ? v.in.includes(o.tipo) : o.tipo === v;
      return o[k] === v;
    });
  return {
    oferta: { findMany: jest.fn(({ where }: any) => Promise.resolve(ofertas.filter((o) => coincide(o, where)))) },
    parametro: { findUnique: jest.fn(() => Promise.resolve(null)) },
  } as any;
}

const linea = (productoId: bigint, categoriaId: bigint | null, cantidad: number, subtotal: number) => ({
  productoId,
  categoriaId,
  cantidad,
  subtotal,
});

describe('REGALO: condición de compra (cantidad o monto)', () => {
  it('cumple con 6 donas (la categoría del alcance) y no cumple con 5', async () => {
    const prisma = fakePrisma([regalo()]);
    const seisDonas = await regalosDisponibles(prisma, { lineas: [linea(1n, DONAS, 6, 30)], subtotal: 30, canal: 'CARTA', ahora: LIMA_21H59 });
    expect(seisDonas).toHaveLength(1);
    expect(seisDonas[0].cumple).toBe(true);

    const cincoDonas = await regalosDisponibles(prisma, { lineas: [linea(1n, DONAS, 5, 25)], subtotal: 25, canal: 'CARTA', ahora: LIMA_21H59 });
    expect(cincoDonas[0].cumple).toBe(false);
  });

  it('no cuenta lo que está fuera de la categoría del alcance', async () => {
    const prisma = fakePrisma([regalo()]);
    const otras = await regalosDisponibles(prisma, { lineas: [linea(2n, 9n, 10, 80)], subtotal: 80, canal: 'CARTA', ahora: LIMA_21H59 });
    expect(otras[0].cumple).toBe(false);
  });

  it('cumple por monto con compra mínima aunque no llegue a la cantidad', async () => {
    const prisma = fakePrisma([regalo({ lleva: null, compra_minima: 50, alcance_categoria_id: null, alcance_categoria_ids: [] })]);
    const justo = await regalosDisponibles(prisma, { lineas: [linea(2n, 9n, 1, 50)], subtotal: 50, canal: 'CARTA', ahora: LIMA_21H59 });
    expect(justo[0].cumple).toBe(true);
    const menos = await regalosDisponibles(prisma, { lineas: [linea(2n, 9n, 1, 49.9)], subtotal: 49.9, canal: 'CARTA', ahora: LIMA_21H59 });
    expect(menos[0].cumple).toBe(false);
  });
});

describe('REGALO: vigencia (horario, canal, límite de usos)', () => {
  const lineas = [linea(1n, DONAS, 6, 30)];

  it('fuera de horario (22:00, hora_hasta exclusiva) no se ofrece; a las 21:59 sí', async () => {
    const prisma = fakePrisma([regalo()]);
    expect(await regalosDisponibles(prisma, { lineas, subtotal: 30, canal: 'CARTA', ahora: LIMA_22H00 })).toEqual([]);
    expect(await regalosDisponibles(prisma, { lineas, subtotal: 30, canal: 'CARTA', ahora: LIMA_21H59 })).toHaveLength(1);
  });

  it('un canal que la oferta no incluye no la ofrece', async () => {
    const prisma = fakePrisma([regalo({ canales: ['CARTA'] })]);
    expect(await regalosDisponibles(prisma, { lineas, subtotal: 30, canal: 'MOZO', ahora: LIMA_21H59 })).toEqual([]);
    expect(await regalosDisponibles(prisma, { lineas, subtotal: 30, canal: 'CARTA', ahora: LIMA_21H59 })).toHaveLength(1);
  });

  it('con el límite de usos agotado no se ofrece', async () => {
    const prisma = fakePrisma([regalo({ limite_usos: 1, usos_actuales: 1 })]);
    expect(await regalosDisponibles(prisma, { lineas, subtotal: 30, canal: 'CARTA', ahora: LIMA_21H59 })).toEqual([]);
  });
});

describe('REGALO: producto elegido', () => {
  it('usa el producto elegido si es de la oferta', () => {
    expect(productoRegaloElegido([30n, 31n], '31')).toBe(31n);
  });

  it('elegido inválido o ausente cae al primero', () => {
    expect(productoRegaloElegido([30n, 31n], '999')).toBe(30n);
    expect(productoRegaloElegido([30n, 31n], undefined)).toBe(30n);
    expect(productoRegaloElegido([], '30')).toBeNull();
  });
});

describe('envío gratis por combo o regalo', () => {
  it('combo en el pedido con delivery deja el envío en S/ 0', async () => {
    const prisma = fakePrisma([combo()]);
    const aplica = await incluyeEnvioGratisPorOferta(prisma, {
      ofertaIdsEnPedido: [20n],
      lineas: [],
      subtotal: 40,
      canal: 'CARTA',
      modalidad: 'DELIVERY',
      ahora: LIMA_21H59,
    });
    expect(aplica).toBe(true);
    const { envio } = await calcularEnvioDelivery(prisma, { subtotal: 40, tarifaZona: 5, canal: 'CARTA', modalidad: 'DELIVERY', envioGratisOferta: aplica, ahora: LIMA_21H59 });
    expect(envio).toBe(0);
  });

  it('en recoger no cambia nada: el combo no da envío gratis y el envío sigue igual', async () => {
    const prisma = fakePrisma([combo()]);
    const aplica = await incluyeEnvioGratisPorOferta(prisma, {
      ofertaIdsEnPedido: [20n],
      lineas: [],
      subtotal: 40,
      canal: 'CARTA',
      modalidad: 'RECOGER',
      ahora: LIMA_21H59,
    });
    expect(aplica).toBe(false);
  });

  it('un combo sin incluye_envio_gratis no da envío gratis', async () => {
    const prisma = fakePrisma([combo({ incluye_envio_gratis: false })]);
    const aplica = await incluyeEnvioGratisPorOferta(prisma, {
      ofertaIdsEnPedido: [20n],
      lineas: [],
      subtotal: 40,
      canal: 'CARTA',
      modalidad: 'DELIVERY',
      ahora: LIMA_21H59,
    });
    expect(aplica).toBe(false);
  });

  it('un regalo con envío gratis, ya cumplido, deja el envío en 0 y ignora su límite (ya contado)', async () => {
    const prisma = fakePrisma([regalo({ limite_usos: 1, usos_actuales: 1 })]);
    const aplica = await incluyeEnvioGratisPorOferta(prisma, {
      ofertaIdsEnPedido: [10n],
      lineas: [],
      subtotal: 30,
      canal: 'CARTA',
      modalidad: 'DELIVERY',
      ahora: LIMA_21H59,
    });
    expect(aplica).toBe(true);
  });
});

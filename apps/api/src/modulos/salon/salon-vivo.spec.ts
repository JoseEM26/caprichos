jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));

import { armarSalonVivo, EntradaSalonVivo, esBebida, PedidoDia, personasDeMesa, tipoProducto } from './salon-vivo.util';
import { SalonVivoService } from './salon-vivo.service';
import { MATRIZ } from '../acceso/permisos';

const ahora = new Date('2026-11-21T20:00:00-05:00');
const hace = (min: number) => new Date(ahora.getTime() - min * 60000);

const el = (id: string, tipo: string, extra: Record<string, unknown> = {}) => ({
  id, tipo, nombre: null, x: 0, y: 0, ancho: 2, alto: 2, numero: null, asientos: null, activo: true, ...extra,
});

const pisos = [
  {
    id: '1', nombre: 'Piso 1', cuadriculaAncho: 20, cuadriculaAlto: 12,
    elementos: [
      el('1', 'MESA', { numero: 1, nombre: 'Mesa 1', asientos: 4 }),
      el('2', 'MESA', { numero: 2, nombre: 'Mesa 2', asientos: 2 }),
      el('3', 'MESA', { numero: 3, nombre: 'Mesa 3', asientos: 4 }),
      el('4', 'MESA', { numero: 4, nombre: 'Mesa 4', asientos: 4 }),
      el('5', 'MESA', { numero: 5, nombre: 'Mesa 5', asientos: 4, activo: false }),
      el('6', 'CAJA'),
    ],
  },
];

const ped = (id: number, extra: Partial<PedidoDia> = {}): PedidoDia => ({
  id: BigInt(id), codigo: `CP-W${id}`, modalidad: 'MESA', estado: 'COLA', cliente_nombre: 'Lucía Pérez Gómez', pago_estado: 'PENDIENTE',
  creado_en: hace(12), pasa_cocina_en: hace(10), listo_en: null, entregado_mesa_en: null, entregado_en: null, cobro_mozo_en: null,
  despachado_en: null, espera_personas: null, mesas: [], comandas: [], lineas: [{ nombre: 'Capuccino', cantidad: 2 }], ...extra,
});

/** findMany de pedidos que contesta con las filas solo a la consulta del día (no a la de lista de espera) */
const soloDia = (filas: unknown[]) => jest.fn(async (a: any) => (a.where.creado_en ? filas : []));

const entrada = (pedidos: PedidoDia[], reservas: EntradaSalonVivo['reservas'] = []): EntradaSalonVivo => ({ ahora, pisos, pedidos, reservas, cajaAbierta: true });

describe('armarSalonVivo', () => {
  it('deriva el estado real de cada mesa y deja fuera las inactivas', () => {
    const r = armarSalonVivo(entrada([
      ped(1, { mesas: [{ mesaId: 1n, nombre: 'Mesa 1', abierta: true }], comandas: [{ estado: 'EN_COCINA', area: { nombre: 'Bebidas' } }, { estado: 'DESPEJADA', area: { nombre: 'Postres' } }] }),
      ped(2, { estado: 'ENTREGADO', entregado_mesa_en: hace(3), mesas: [{ mesaId: 2n, nombre: 'Mesa 2', abierta: true }] }),
      ped(3, { estado: 'ENTREGADO', entregado_mesa_en: hace(8), cobro_mozo_en: hace(1), mesas: [{ mesaId: 3n, nombre: 'Mesa 3', abierta: true }] }),
    ], [{ id: 9n, nombre: 'Marco', personas: 3, hora: new Date('2026-11-21T21:00:00-05:00'), pedido_id: null, mesas: [{ mesaId: 4n, nombre: 'Mesa 4' }] }]));
    const est = Object.fromEntries(r.mesas.map((m) => [m.numero, m.estado]));
    expect(est).toEqual({ 1: 'ESPERANDO', 2: 'COMIENDO', 3: 'POR_COBRAR', 4: 'RESERVADA' });
    expect(r.mesas).toHaveLength(4);
    expect(r.mesas[0].pedido).toMatchObject({ codigo: 'CP-W1', minutos: 10, areasPendientes: ['Bebidas'] });
    expect(r.mesas[3].reserva).toEqual({ hora: '21:00', nombre: 'Marco', personas: 3 });
    expect(r.conteos).toMatchObject({ mesasOcupadas: 3, mesasTotal: 4 });
  });

  it('preparando con todas las áreas despejadas cuenta como LISTO (sin pulsar «Despachar»)', () => {
    const mesa4 = [{ mesaId: 4n, nombre: 'Mesa 4', abierta: true }];
    const todas = [{ estado: 'DESPEJADA', area: { nombre: 'Bebidas' } }, { estado: 'DESPEJADA', area: { nombre: 'Salados' } }];
    const r = armarSalonVivo(entrada([ped(1185, { estado: 'PREPARANDO', mesas: mesa4, comandas: todas })]));
    expect(r.despacho.map((p) => p.codigo)).toEqual(['CP-W1185']);
    expect(r.cocina).toHaveLength(0);
    expect(r.despacho[0].estado).toBe('LISTO');
    const media = armarSalonVivo(entrada([ped(1186, { estado: 'PREPARANDO', mesas: mesa4, comandas: [todas[0], { estado: 'EN_COCINA', area: { nombre: 'Salados' } }] })]));
    expect(media.cocina).toHaveLength(1);
    expect(media.despacho).toHaveLength(0);
  });

  it('transiciones del pedido de mesa: cocina → LISTO → ENTREGADO (con o sin «entregado en mesa») → comiendo', () => {
    const mesa1 = [{ mesaId: 1n, nombre: 'Mesa 1', abierta: true }];
    const est = (p: PedidoDia) => armarSalonVivo(entrada([p])).mesas.find((m) => m.numero === 1)!.estado;
    expect(est(ped(1, { estado: 'PREPARANDO', mesas: mesa1 }))).toBe('ESPERANDO');
    expect(est(ped(1, { estado: 'LISTO', listo_en: hace(1), mesas: mesa1 }))).toBe('ESPERANDO');
    expect(armarSalonVivo(entrada([ped(1, { estado: 'LISTO', mesas: mesa1 })])).despacho).toHaveLength(1);
    expect(est(ped(1, { estado: 'LISTO', entregado_mesa_en: hace(1), mesas: mesa1 }))).toBe('COMIENDO');
    // ENTREGADO sin entregado_mesa_en (antes se quedaba «esperando» para siempre)
    expect(est(ped(1, { estado: 'ENTREGADO', mesas: mesa1 }))).toBe('COMIENDO');
    expect(est(ped(1, { estado: 'ENTREGADO', cobro_mozo_en: hace(1), mesas: mesa1 }))).toBe('POR_COBRAR');
    // mesa cerrada: el cliente se va
    expect(est(ped(1, { estado: 'ENTREGADO', mesas: [{ mesaId: 1n, nombre: 'Mesa 1', abierta: false }] }))).toBe('LIBRE');
  });

  it('si una mesa tiene un pedido viejo entregado y uno nuevo en cocina, manda el nuevo sin depender del orden', () => {
    const mesa1 = [{ mesaId: 1n, nombre: 'Mesa 1', abierta: true }];
    const viejo = ped(1, { estado: 'ENTREGADO', creado_en: hace(60), mesas: mesa1 });
    const nuevo = ped(2, { estado: 'COLA', creado_en: hace(5), mesas: mesa1 });
    for (const orden of [[viejo, nuevo], [nuevo, viejo]]) {
      expect(armarSalonVivo(entrada(orden)).mesas.find((m) => m.numero === 1)!.pedido!.codigo).toBe('CP-W2');
    }
  });

  it('clasifica caja, cocina, despacho y reparto; ignora anulados y pedidos sin pagar en línea', () => {
    const r = armarSalonVivo(entrada([
      ped(10, { modalidad: 'LLEVAR', estado: 'COLA' }),
      ped(11, { modalidad: 'LLEVAR', estado: 'LISTO', pago_estado: 'PAGADO' }),
      ped(12, { modalidad: 'DELIVERY', estado: 'EN_CAMINO', pago_estado: 'PAGADO' }),
      ped(13, { estado: 'ANULADO' }),
      ped(14, { estado: 'POR_PAGAR' }),
      ped(15, { modalidad: 'DELIVERY', estado: 'ENTREGADO', pago_estado: 'PAGADO', pasa_cocina_en: hace(40), listo_en: hace(30) }),
    ]));
    expect(r.caja.map((p) => p.codigo)).toEqual(['CP-W10']);
    expect(r.cocina.map((p) => p.codigo)).toEqual(['CP-W10']);
    expect(r.despacho.map((p) => p.codigo)).toEqual(['CP-W11']);
    expect(armarSalonVivo(entrada([ped(40, { estado: 'LISTO', mesas: [{ mesaId: 3n, nombre: 'Mesa 3', abierta: true }] })])).despacho[0].mesaIds).toEqual(['3']);
    expect(r.enReparto.map((p) => p.codigo)).toEqual(['CP-W12']);
    expect(r.conteos).toMatchObject({ pedidosHoy: 4, entregadosHoy: 1, deliveryEntregadosHoy: 1, minutosCocinaPromedio: 10 });
  });

  it('calcula personas con la reserva o la espera, tope en los asientos; sin dato queda null', () => {
    const r = armarSalonVivo(entrada([
      ped(20, { mesas: [{ mesaId: 1n, nombre: 'Mesa 1', abierta: true }], espera_personas: 9 }),
      ped(21, { mesas: [{ mesaId: 2n, nombre: 'Mesa 2', abierta: true }] }),
    ]));
    expect(r.mesas.find((m) => m.numero === 1)!.pedido!.personas).toBe(4);
    expect(r.mesas.find((m) => m.numero === 2)!.pedido!.personas).toBeNull();
  });

  it('suma la carga por área solo de comandas sin despejar y no expone datos personales', () => {
    const r = armarSalonVivo(entrada([
      ped(30, { comandas: [{ estado: 'EN_COCINA', area: { nombre: 'Bebidas' } }, { estado: 'EN_COCINA', area: { nombre: 'Salados' } }] }),
      ped(31, { comandas: [{ estado: 'EN_COCINA', area: { nombre: 'Bebidas' } }, { estado: 'DESPEJADA', area: { nombre: 'Salados' } }] }),
    ]));
    expect(r.cargaCocina).toEqual([{ area: 'Bebidas', pendientes: 2 }, { area: 'Salados', pendientes: 1 }]);
    expect(r.cocina[0].cliente).toBe('Lucía');
    const json = JSON.stringify(r);
    expect(json).not.toMatch(/telefono|dni|Pérez/i);
  });
});

const L = (nombre: string, categoria: string | null, extra: Record<string, unknown> = {}) => ({
  nombre, cantidad: 1, producto: categoria ? { categoria: { nombre: categoria } } : null, ...extra,
});
const mesa1 = [{ mesaId: 1n, nombre: 'Mesa 1', abierta: true }];

describe('tipoProducto', () => {
  it('clasifica por categoría real de producción, luego por producto y luego por área', () => {
    expect(tipoProducto('Frappé Oreo', 'FRAPPES', 'Bebidas')).toBe('FRAPPE');
    expect(tipoProducto('Limonada', 'ICED', null)).toBe('ICED');
    expect(tipoProducto('Fresa', 'FROZEN', null)).toBe('FROZEN');
    expect(tipoProducto('Capuccino', 'CALIENTES', null)).toBe('CALIENTE');
    expect(tipoProducto('Waffle clásico', 'WAFFLES', null)).toBe('WAFFLE');
    expect(tipoProducto('Sándwich de pollo', 'SALADOS', null)).toBe('SALADO');
    expect(tipoProducto('Torta de chocolate', 'POSTRES', null)).toBe('POSTRE');
    expect(tipoProducto('Dúo Frappé + Waffle', 'COMBOS', 'Bebidas')).toBe('COMBO');
    expect(tipoProducto('Panqueque de fresa', 'POSTRES', null)).toBe('POSTRE'); // manda la categoría
    expect(tipoProducto('Panqueque de fresa', null, null)).toBe('PANQUEQUE');
    expect(tipoProducto('Dona de azúcar', null, null)).toBe('DONA');
    expect(tipoProducto('Croissant', null, null)).toBe('SALADO');
    expect(tipoProducto('Café americano', null, null)).toBe('CALIENTE');
    expect(tipoProducto('Cosa rara', null, 'Bebidas')).toBe('BEBIDA');
    expect(tipoProducto('Cosa rara', null, null)).toBe('OTRO');
    expect(esBebida('FRAPPE')).toBe(true);
    expect(esBebida('WAFFLE')).toBe(false);
  });
});

describe('bebidas, líneas y personas del pedido', () => {
  it('4 frappés (categoría FRAPPES) en mesa de 4: bebidas 4 y personas 4 sin reserva, por los nombres «Para»', () => {
    const lineas = ['Ana Ruiz', 'Beto', 'Carla', 'Dani'].map((n) => L('Frappé Oreo', 'FRAPPES', { nombres_persona: [n], area: { nombre: 'Bebidas' }, tamano: 'Grande', opciones: [{ nombre: 'Leche de almendra', grupo: 'Leche' }] }));
    const r = armarSalonVivo(entrada([ped(80, { lineas, mesas: mesa1 })]));
    const m = r.mesas[0].pedido!;
    expect(m.bebidas).toBe(4);
    expect(m.personas).toBe(4);
    expect(m.lineas![0]).toMatchObject({ tipo: 'FRAPPE', area: 'Bebidas', tamano: 'Grande', opciones: ['Leche de almendra'], para: ['Ana'], listas: 0, despachadas: 0 });
    expect(r.cocina[0].bebidas).toBe(4);
    expect(r.cocina[0].lineas).toHaveLength(4);
    expect(r.conteos.personas).toBe(4);
  });

  it('waffles, panqueque, combo y postres no cuentan como bebida; opciones tope 3 y «Para» sin duplicados', () => {
    const lineas = [
      L('Waffle', 'WAFFLES'), L('Panqueque', null), L('Dúo', 'COMBOS'), L('Torta', 'POSTRES'),
      L('Iced té', 'ICED', { cantidad: 2, nombres_persona: ['Ana', 'Ana López'], opciones: ['a', 'b', 'c', 'd'] }),
      L('Latte', 'CALIENTES'), L('Raro', null, { area: { nombre: 'Bebidas' } }),
    ];
    const r = armarSalonVivo(entrada([ped(81, { lineas, mesas: mesa1 })]));
    expect(r.mesas[0].pedido!.lineas!.map((l) => l.tipo)).toEqual(['WAFFLE', 'PANQUEQUE', 'COMBO', 'POSTRE', 'ICED', 'CALIENTE', 'BEBIDA']);
    expect(r.mesas[0].pedido!.bebidas).toBe(2 + 1 + 1);
    expect(r.mesas[0].pedido!.lineas![4]).toMatchObject({ para: ['Ana'], opciones: ['a', 'b', 'c'] });
    expect(r.mesas[0].pedido!.personas).toBe(1);
  });

  it('conteos.personas usa la misma regla: reserva > nombres Para > bebidas > 2, acotado a las sillas', () => {
    const r = armarSalonVivo(entrada([
      ped(82, { lineas: [L('Frappé', 'FRAPPES', { cantidad: 3 })], mesas: mesa1 }), // sin Para: 3 bebidas
      ped(83, { lineas: [L('Waffle', 'WAFFLES')], mesas: [{ mesaId: 2n, nombre: 'Mesa 2', abierta: true }] }), // sin bebidas: 2 (mesa de 2)
      ped(84, { lineas: [L('Frappé', 'FRAPPES', { cantidad: 9 })], mesas: [{ mesaId: 3n, nombre: 'Mesa 3', abierta: true }] }), // tope 4 sillas
    ]));
    expect(r.mesas.map((m) => m.pedido?.personas)).toEqual([null, null, null, undefined]);
    expect(r.conteos.personas).toBe(3 + 2 + 4);
    expect(personasDeMesa({ reservaPersonas: 5, lineas: [], asientos: 4 })).toBe(4);
    expect(personasDeMesa({ esperaPersonas: 2, lineas: [], asientos: 4 })).toBe(2);
  });

  it('en reparto trae repartidor, ETA y minutos en ruta; sin datos, null', () => {
    const r = armarSalonVivo(entrada([
      ped(90, { modalidad: 'DELIVERY', estado: 'EN_CAMINO', despachado_en: hace(7), repartidor: 'Luis', eta_min: 15, eta_max: 25 }),
      ped(91, { modalidad: 'DELIVERY', estado: 'EN_CAMINO' }),
    ]));
    expect(r.enReparto[0]).toMatchObject({ repartidor: 'Luis', etaMin: 25, minutosEnRuta: 7 });
    expect(r.enReparto[1]).toMatchObject({ repartidor: null, etaMin: null, minutosEnRuta: null });
  });
});

describe('espera y personal (servicio)', () => {
  it('arma la lista de espera con nombre de pila y el personal presente con un solo viaje por tabla', async () => {
    const prisma: any = {
      piso: { findMany: jest.fn().mockResolvedValue([]) },
      pedido: { findMany: jest.fn(async (a: any) => (a.where.creado_en ? [] : [{ cliente_nombre: 'Rosa Quispe', espera_personas: 3, espera_mesa_desde: hace(9) }, { cliente_nombre: null, espera_personas: null, espera_mesa_desde: hace(1) }])) },
      reserva: { findMany: jest.fn().mockResolvedValue([]) },
      caja: { findFirst: jest.fn().mockResolvedValue(null) },
      asistenciaMarca: { findMany: jest.fn().mockResolvedValue([
        { party_id: 1n, tipo: 'ENTRADA' }, { party_id: 2n, tipo: 'ENTRADA' }, { party_id: 2n, tipo: 'SALIDA' },
        { party_id: 3n, tipo: 'ENTRADA' }, { party_id: 4n, tipo: 'ENTRADA' }, { party_id: 5n, tipo: 'ENTRADA' }, { party_id: 5n, tipo: 'SALIDA_ALMUERZO' },
      ]) },
      userAccount: { findMany: jest.fn().mockResolvedValue([
        { party_id: 1n, rol: 'COCINA', rolesExtra: [], areasCocina: [{ area: { nombre: 'Salados' } }] },
        { party_id: 3n, rol: 'ADMIN', rolesExtra: [{ rol: 'MOZO' }], areasCocina: [] },
        { party_id: 4n, rol: 'ADMIN', rolesExtra: [], areasCocina: [] },
      ]) },
      person: { findMany: jest.fn().mockResolvedValue([{ party_id: 1n, nombres: 'Pedro Pablo', avatar_url: null, avatar_config: null }, { party_id: 3n, nombres: 'Mía', avatar_url: null, avatar_config: null }, { party_id: 4n, nombres: 'Jefe', avatar_url: null, avatar_config: null }]) },
    };
    const r = await new SalonVivoService(prisma).obtener(ahora);
    expect(r.espera).toEqual([{ nombre: 'Rosa', personas: 3, minutos: 9 }, { nombre: null, personas: 1, minutos: 1 }]);
    expect(r.personal).toEqual([{ nombre: 'Pedro', rol: 'COCINERO', area: 'Salados' }, { nombre: 'Mía', rol: 'MOZO', area: null }]);
    expect(prisma.userAccount.findMany.mock.calls[0][0].where.party_id.in).toEqual([1n, 3n, 4n]);
    expect(prisma.person.findMany).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(r)).not.toMatch(/party_id|telefono|Quispe/i);
  });
});

describe('avatar del cliente', () => {
  const avatares = new Map([['77', { url: '/archivos/avatar-77.png', config: { genero: 'mujer' } }]]);
  it('sale en el pedido vivo y en el de la mesa; sin avatar o sin cliente es null', () => {
    const r = armarSalonVivo({ ...entrada([
      ped(50, { party_id: 77n, mesas: [{ mesaId: 1n, nombre: 'Mesa 1', abierta: true }] }),
      ped(51, { party_id: 88n, mesas: [{ mesaId: 2n, nombre: 'Mesa 2', abierta: true }] }),
      ped(52, { modalidad: 'LLEVAR' }),
    ]), avatares });
    expect(r.cocina.map((p) => p.avatar)).toEqual([{ url: '/archivos/avatar-77.png', config: { genero: 'mujer' } }, null, null]);
    expect(r.mesas.find((m) => m.numero === 1)!.pedido!.avatar).toEqual({ url: '/archivos/avatar-77.png', config: { genero: 'mujer' } });
    expect(r.mesas.find((m) => m.numero === 2)!.pedido!.avatar).toBeNull();
  });

  it('el servicio consulta Person una sola vez para todos los pedidos y no filtra otros datos', async () => {
    const prisma: any = {
      piso: { findMany: jest.fn().mockResolvedValue([]) },
      pedido: { findMany: soloDia([
        { ...ped(60, { party_id: 5n }), mesas: [] }, { ...ped(61, { party_id: 5n }), mesas: [] }, { ...ped(62, { party_id: 6n }), mesas: [] }, { ...ped(63), mesas: [] },
      ]) },
      reserva: { findMany: jest.fn().mockResolvedValue([]) },
      caja: { findFirst: jest.fn().mockResolvedValue(null) }, asistenciaMarca: { findMany: jest.fn().mockResolvedValue([]) },
      person: { findMany: jest.fn().mockResolvedValue([
        { party_id: 5n, avatar_url: '/archivos/a5.png', avatar_config: { genero: 'hombre' } },
        { party_id: 6n, avatar_url: null, avatar_config: null },
      ]) },
    };
    const r = await new SalonVivoService(prisma).obtener(ahora);
    expect(prisma.person.findMany).toHaveBeenCalledTimes(1);
    const q = prisma.person.findMany.mock.calls[0][0];
    expect(q.where.party_id.in).toEqual([5n, 6n]);
    expect(Object.keys(q.select).sort()).toEqual(['avatar_config', 'avatar_url', 'nombres', 'party_id']);
    expect(r.cocina.map((p) => p.avatar?.url ?? null)).toEqual(['/archivos/a5.png', '/archivos/a5.png', null, null]);
    expect(JSON.stringify(r)).not.toMatch(/party_id|telefono/i);
  });

  it('un pedido sin party se une por el celular del pedido con la cuenta de ese celular, sin exponer el celular', async () => {
    const prisma: any = {
      piso: { findMany: jest.fn().mockResolvedValue([]) },
      pedido: { findMany: soloDia([{ ...ped(70, { cliente_telefono: '987654321' }), mesas: [] }]) },
      reserva: { findMany: jest.fn().mockResolvedValue([]) },
      caja: { findFirst: jest.fn().mockResolvedValue(null) }, asistenciaMarca: { findMany: jest.fn().mockResolvedValue([]) },
      customerAccount: { findMany: jest.fn().mockResolvedValue([{ telefono: '987654321', party_id: 9n }]) },
      person: { findMany: jest.fn().mockResolvedValue([{ party_id: 9n, avatar_url: '/archivos/a9.png', avatar_config: { genero: 'mujer' } }]) },
    };
    const r = await new SalonVivoService(prisma).obtener(ahora);
    expect(prisma.customerAccount.findMany.mock.calls[0][0].where).toMatchObject({ telefono: { in: ['987654321'] }, activo: true });
    expect(prisma.person.findMany.mock.calls[0][0].where.party_id.in).toEqual([9n]);
    expect(r.cocina[0].avatar?.url).toBe('/archivos/a9.png');
    expect(JSON.stringify(r)).not.toMatch(/987654321|party_id|telefono/i);
  });

  it('sin pedidos con cliente no consulta Person', async () => {
    const prisma: any = {
      piso: { findMany: jest.fn().mockResolvedValue([]) }, pedido: { findMany: soloDia([]) },
      reserva: { findMany: jest.fn().mockResolvedValue([]) }, caja: { findFirst: jest.fn().mockResolvedValue(null) }, asistenciaMarca: { findMany: jest.fn().mockResolvedValue([]) },
      person: { findMany: jest.fn() },
    };
    await new SalonVivoService(prisma).obtener(ahora);
    expect(prisma.person.findMany).not.toHaveBeenCalled();
  });
});

describe('SalonVivoService', () => {
  it('lee de Prisma solo el día de Lima y entrega el plano activo', async () => {
    const prisma: any = {
      piso: { findMany: jest.fn().mockResolvedValue([{ id: 1n, nombre: 'Piso 1', cuadricula_ancho: 20, cuadricula_alto: 12, elementos: [{ id: 7n, tipo: 'MESA', nombre: 'Mesa 1', x: 1, y: 1, ancho: 2, alto: 2, numero: 1, asientos: 4, activo: true }] }]) },
      pedido: { findMany: soloDia([]) },
      reserva: { findMany: jest.fn().mockResolvedValue([]) },
      caja: { findFirst: jest.fn().mockResolvedValue(null) }, asistenciaMarca: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const r = await new SalonVivoService(prisma).obtener(ahora);
    expect(prisma.piso.findMany.mock.calls[0][0].where).toEqual({ activo: true });
    const w = prisma.pedido.findMany.mock.calls[0][0].where;
    expect(w.creado_en.gte.toISOString()).toBe('2026-11-21T05:00:00.000Z');
    expect(w.es_personal).toBe(false);
    expect(r.cajaAbierta).toBe(false);
    expect(r.mesas[0]).toMatchObject({ id: '7', estado: 'LIBRE', asientos: 4 });
  });
});

describe('permiso salon_vivo/ver', () => {
  it('lo tienen ADMIN, SUPERVISOR y CAJERO y no el resto', () => {
    expect(MATRIZ.ADMIN).toContain('salon_vivo/ver');
    expect(MATRIZ.CAJERO).toContain('salon_vivo/ver');
    expect(MATRIZ.SUPERVISOR).toContain('salon_vivo/ver');
    for (const rol of ['MOZO', 'COCINA', 'ALMACEN', 'REPARTIDOR', 'MARKETING']) expect(MATRIZ[rol]).not.toContain('salon_vivo/ver');
  });
});

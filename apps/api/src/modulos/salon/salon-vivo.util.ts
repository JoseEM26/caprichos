/**
 * Salón en vivo: arma, con función pura, lo que dibuja la vista 3D del panel (plano + estado real).
 * Nunca lleva teléfonos, documentos ni montos: solo nombres de pila, códigos, áreas y minutos.
 */

export type EstadoMesaVivo = 'LIBRE' | 'ESPERANDO' | 'COMIENDO' | 'POR_COBRAR' | 'RESERVADA';

export interface ElementoVivo {
  id: string;
  tipo: string;
  nombre: string | null;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  numero: number | null;
  asientos: number | null;
  activo: boolean;
}

export interface PisoVivo {
  id: string;
  nombre: string;
  cuadriculaAncho: number;
  cuadriculaAlto: number;
  elementos: ElementoVivo[];
}

export interface AreaVivo {
  nombre: string;
  estado: 'PENDIENTE' | 'LISTA';
}

/** Avatar del cliente del pedido: solo retrato y configuración 3D (nunca teléfono ni documento). */
export interface AvatarVivo {
  url: string | null;
  config: object | null;
}

export type TipoProducto =
  | 'FRAPPE' | 'ICED' | 'FROZEN' | 'CALIENTE' | 'BEBIDA'
  | 'WAFFLE' | 'PANQUEQUE' | 'DONA' | 'SALADO' | 'POSTRE' | 'COMBO' | 'OTRO';

export interface LineaVivo {
  nombre: string;
  cantidad: number;
  tipo: TipoProducto;
  area: string | null;
  tamano: string | null;
  opciones: string[];
  para: string[];
  listas: number;
  despachadas: number;
}

export const esBebida = (t: TipoProducto) => ['FRAPPE', 'ICED', 'FROZEN', 'CALIENTE', 'BEBIDA'].includes(t);

const sinTildes = (t: string | null | undefined): string =>
  (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const REGLAS_CATEGORIA: Array<[RegExp, TipoProducto]> = [
  [/frappe/, 'FRAPPE'], [/iced/, 'ICED'], [/frozen/, 'FROZEN'], [/caliente/, 'CALIENTE'], [/waffle/, 'WAFFLE'],
  [/panqueque|pancake/, 'PANQUEQUE'], [/\bdona/, 'DONA'], [/salado/, 'SALADO'], [/postre/, 'POSTRE'], [/combo/, 'COMBO'], [/bebida/, 'BEBIDA'],
];
const REGLAS_PRODUCTO: Array<[RegExp, TipoProducto]> = [
  [/panqueque|pancake/, 'PANQUEQUE'], [/\bdona|donut/, 'DONA'], [/waffle/, 'WAFFLE'],
  [/frappe/, 'FRAPPE'], [/\biced\b|helado/, 'ICED'], [/frozen/, 'FROZEN'],
  [/croissant|croasan|sandwich|empanada|tequeno|pizza|hamburguesa|salchipapa|pan con/, 'SALADO'],
  [/torta|cake|postre|cheesecake|brownie|galleta|alfajor|pie\b/, 'POSTRE'],
  [/cafe|capuccino|cappuccino|latte|espresso|americano|mocaccino|\bte\b|infusion|chocolate caliente|caliente/, 'CALIENTE'],
  [/jugo|limonada|gaseosa|\bagua\b|smoothie|batido|chicha|bebida/, 'BEBIDA'],
];
const REGLAS_AREA: Array<[RegExp, TipoProducto]> = [[/bebida/, 'BEBIDA'], [/salado/, 'SALADO'], [/postre/, 'POSTRE']];

const primera = (reglas: Array<[RegExp, TipoProducto]>, texto: string): TipoProducto | null =>
  reglas.find(([r]) => r.test(texto))?.[1] ?? null;

/** Clasifica una línea: primero por categoría, luego por palabras del producto y al final por área de cocina. */
export const tipoProducto = (producto: string | null | undefined, categoria: string | null | undefined, area: string | null | undefined): TipoProducto =>
  primera(REGLAS_CATEGORIA, sinTildes(categoria)) ?? primera(REGLAS_PRODUCTO, sinTildes(producto)) ?? primera(REGLAS_AREA, sinTildes(area)) ?? 'OTRO';

export interface PedidoVivo {
  id: string;
  codigo: string;
  modalidad: string;
  estado: string;
  cliente: string | null;
  mesas: string[];
  /** Ids de las mesas del plano donde está el pedido (para llevárselo) */
  mesaIds: string[];
  minutos: number;
  productos: number;
  /** Bebidas del pedido (acompañantes en la escena 3D) */
  bebidas: number;
  items: string[];
  /** Todas las líneas con su tipo (sin tope) */
  lineas?: LineaVivo[];
  areas: AreaVivo[];
  avatar: AvatarVivo | null;
  /** Solo en reparto */
  repartidor?: string | null;
  etaMin?: number | null;
  minutosEnRuta?: number | null;
}

export interface MesaVivo {
  id: string;
  pisoId: string;
  numero: number | null;
  nombre: string;
  asientos: number;
  estado: EstadoMesaVivo;
  pedido: { id: string; codigo: string; personas: number | null; bebidas: number; productos: number; minutos: number; areasPendientes: string[]; avatar: AvatarVivo | null; lineas?: LineaVivo[] } | null;
  reserva: { hora: string; nombre: string; personas: number } | null;
}

export interface ReservaVivo {
  hora: string;
  nombre: string;
  personas: number;
  mesas: string[];
}

export interface SalonVivo {
  generadoEn: string;
  cajaAbierta: boolean;
  pisos: PisoVivo[];
  mesas: MesaVivo[];
  caja: PedidoVivo[];
  cocina: PedidoVivo[];
  despacho: PedidoVivo[];
  enReparto: PedidoVivo[];
  reservas: ReservaVivo[];
  cargaCocina: Array<{ area: string; pendientes: number }>;
  conteos: {
    pedidosHoy: number;
    entregadosHoy: number;
    deliveryEntregadosHoy: number;
    mesasOcupadas: number;
    mesasTotal: number;
    personas: number;
    minutosCocinaPromedio: number | null;
  };
  /** Grupos en lista de espera de mesa (solo nombre de pila) */
  espera?: Array<{ personas: number; minutos: number; nombre: string | null }>;
  /** Personal con entrada marcada hoy y sin salida (solo nombre de pila) */
  personal?: Array<{ nombre: string; rol: 'MOZO' | 'COCINERO' | 'REPARTIDOR' | 'CAJERO'; area: string | null }>;
  camaraRemota?: 'general' | 'cocina' | 'salon' | 'capri' | null;
}

/** Pedido del día tal como sale de Prisma (solo lo necesario). */
export interface PedidoDia {
  id: bigint;
  party_id?: bigint | null;
  cliente_telefono?: string | null;
  codigo: string;
  modalidad: string;
  estado: string;
  cliente_nombre: string | null;
  pago_estado: string | null;
  creado_en: Date;
  pasa_cocina_en: Date | null;
  listo_en: Date | null;
  entregado_mesa_en: Date | null;
  entregado_en: Date | null;
  cobro_mozo_en: Date | null;
  despachado_en: Date | null;
  espera_personas: number | null;
  mesas: Array<{ mesaId: bigint | null; nombre: string | null; abierta: boolean }>;
  comandas: Array<{ estado: string; area: { nombre: string } }>;
  lineas: Array<{
    nombre: string; cantidad: number; producto?: { categoria: { nombre: string } | null } | null;
    tamano?: string | null; opciones?: unknown; nombres_persona?: string[]; listas?: number; despachadas?: number; area?: { nombre: string } | null;
  }>;
  /** Nombre de pila del repartidor asignado, resuelto por el servicio */
  repartidor?: string | null;
  eta_min?: number | null;
  eta_max?: number | null;
}

export interface ReservaDia {
  id: bigint;
  nombre: string;
  personas: number;
  hora: Date;
  pedido_id: bigint | null;
  mesas: Array<{ mesaId: bigint | null; nombre: string | null }>;
}

export interface EntradaSalonVivo {
  ahora: Date;
  pisos: PisoVivo[];
  pedidos: PedidoDia[];
  reservas: ReservaDia[];
  cajaAbierta: boolean;
  /** Avatares por party_id (clave en texto), cargados con una sola consulta */
  avatares?: Map<string, AvatarVivo>;
  espera?: SalonVivo['espera'];
  personal?: SalonVivo['personal'];
}

/** Privacidad del cliente en la pantalla: solo la inicial y asteriscos («Ale» → «A**»). */
const nombreDePila = (n: string | null | undefined): string | null => {
  const p = (n ?? '').trim().split(/\s+/)[0];
  return p ? [...p][0] + '*'.repeat(Math.max(1, [...p].length - 1)) : null;
};

const minutosDesde = (d: Date | null | undefined, ahora: Date): number =>
  d ? Math.max(0, Math.floor((ahora.getTime() - d.getTime()) / 60000)) : 0;

const horaLima = (d: Date): string =>
  new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima' }).format(d);

const avatarDe = (p: PedidoDia, avatares?: Map<string, AvatarVivo>): AvatarVivo | null =>
  (p.party_id != null ? avatares?.get(String(p.party_id)) : undefined) ?? null;

/**
 * Estado para la escena: un pedido en cola o preparación con TODAS sus áreas despejadas ya está listo para llevar,
 * aunque nadie haya pulsado «Despachar» (si no, la TV lo mostraba pendiente con todo listo en cocina).
 */
export const estadoEfectivo = (p: PedidoDia): string =>
  ['COLA', 'PREPARANDO'].includes(p.estado) && p.comandas.length > 0 && p.comandas.every((c) => c.estado === 'DESPEJADA') ? 'LISTO' : p.estado;

function aPedidoVivo(p: PedidoDia, ahora: Date, avatares?: Map<string, AvatarVivo>, reparto = false): PedidoVivo {
  const lineas = lineasVivas(p);
  const eta = p.eta_max ?? p.eta_min ?? null;
  return {
    id: String(p.id),
    codigo: p.codigo,
    modalidad: p.modalidad,
    estado: estadoEfectivo(p),
    cliente: nombreDePila(p.cliente_nombre),
    mesas: p.mesas.filter((m) => m.abierta).map((m) => m.nombre ?? '').filter(Boolean),
    mesaIds: p.mesas.filter((m) => m.abierta && m.mesaId != null).map((m) => String(m.mesaId)),
    minutos: minutosDesde(p.pasa_cocina_en ?? p.creado_en, ahora),
    productos: p.lineas.reduce((s, l) => s + (l.cantidad || 0), 0),
    bebidas: bebidasDe(lineas),
    lineas,
    // Hasta 4 líneas con su cantidad («2 × Capuccino»); si hay más, una última «y N más»
    items: [...p.lineas.slice(0, 4).map((l) => `${l.cantidad || 1} × ${l.nombre}`), ...(p.lineas.length > 4 ? [`y ${p.lineas.length - 4} más`] : [])],
    areas: p.comandas.map((c) => ({ nombre: c.area.nombre, estado: c.estado === 'DESPEJADA' ? 'LISTA' : 'PENDIENTE' })),
    avatar: avatarDe(p, avatares),
    ...(reparto ? { repartidor: p.repartidor ?? null, etaMin: eta, minutosEnRuta: p.despachado_en ? minutosDesde(p.despachado_en, ahora) : null } : {}),
  };
}

/** Hasta 3 nombres legibles de las opciones elegidas (Json: [{ nombre, grupo, ... }] o textos). */
const opcionesDe = (o: unknown): string[] =>
  (Array.isArray(o) ? o : [])
    .map((x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? String((x as { nombre?: unknown }).nombre ?? '') : ''))
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 3);

const nombresPara = (l: { nombres_persona?: string[] }): string[] =>
  [...new Set((l.nombres_persona ?? []).map((n) => nombreDePila(n)).filter((n): n is string => !!n))];

export const lineasVivas = (p: PedidoDia): LineaVivo[] =>
  p.lineas.map((l) => ({
    nombre: l.nombre,
    cantidad: l.cantidad || 0,
    tipo: tipoProducto(l.nombre, l.producto?.categoria?.nombre, l.area?.nombre),
    area: l.area?.nombre ?? null,
    tamano: l.tamano ?? null,
    opciones: opcionesDe(l.opciones),
    para: nombresPara(l),
    listas: l.listas ?? 0,
    despachadas: l.despachadas ?? 0,
  }));

const bebidasDe = (ls: LineaVivo[]): number => ls.reduce((s, l) => s + (esBebida(l.tipo) ? l.cantidad : 0), 0);

/**
 * Personas sentadas en una mesa (una sola regla para mesa y conteo):
 * reserva ?? personas de la espera ?? nombres «Para» distintos de todas las líneas; acotado a las sillas. null si no se sabe.
 */
export function personasDeMesa(p: { reservaPersonas?: number | null; esperaPersonas?: number | null; lineas: LineaVivo[]; asientos: number }): number | null {
  const para = new Set(p.lineas.flatMap((l) => l.para)).size;
  const n = p.reservaPersonas ?? p.esperaPersonas ?? (para > 0 ? para : null);
  return n && n > 0 ? Math.min(n, p.asientos) : null;
}

const esMesa = (p: PedidoDia) => p.modalidad === 'MESA';

/** Mesa servida (el cliente ya come): entregada en mesa o el pedido ya figura entregado. */
const servida = (p: PedidoDia) => !!p.entregado_mesa_en || p.estado === 'ENTREGADO';

export function armarSalonVivo(e: EntradaSalonVivo): SalonVivo {
  const { ahora } = e;
  // Pedidos vivos del día: sin anulados, sin los que aún esperan pago en línea o su día
  const vivos = e.pedidos.filter((p) => !['ANULADO', 'POR_PAGAR', 'PROGRAMADO'].includes(p.estado));

  // Por cobrar: para llevar sin pagar, o mesa ya servida / con cuenta enviada y sin pagar
  const caja = vivos.filter(
    (p) =>
      p.pago_estado === 'PENDIENTE' &&
      (p.modalidad === 'LLEVAR' || (esMesa(p) && (servida(p) || !!p.cobro_mozo_en))),
  );
  const cocina = vivos.filter((p) => ['COLA', 'PREPARANDO'].includes(estadoEfectivo(p)));
  const despacho = vivos.filter((p) => estadoEfectivo(p) === 'LISTO' && (esMesa(p) ? !p.entregado_mesa_en : true));
  const enReparto = vivos.filter((p) => p.modalidad === 'DELIVERY' && p.estado === 'EN_CAMINO');

  // Mesas
  const pedidoPorMesa = new Map<string, PedidoDia>();
  // Del más viejo al más nuevo: si una mesa tiene dos pedidos, manda el último (el que está vivo ahora)
  for (const p of [...vivos].sort((x, y) => x.creado_en.getTime() - y.creado_en.getTime())) {
    if (!esMesa(p) || p.estado === 'ENTREGADO' && !p.mesas.some((m) => m.abierta)) continue;
    for (const m of p.mesas) if (m.abierta && m.mesaId != null) pedidoPorMesa.set(String(m.mesaId), p);
  }
  const reservaPorMesa = new Map<string, ReservaDia>();
  const proximas = e.reservas
    .filter((r) => r.hora.getTime() >= ahora.getTime() - 30 * 60000)
    .sort((a, b) => a.hora.getTime() - b.hora.getTime());
  for (const r of proximas) for (const m of r.mesas) if (m.mesaId != null && !reservaPorMesa.has(String(m.mesaId))) reservaPorMesa.set(String(m.mesaId), r);

  const mesas: MesaVivo[] = [];
  for (const piso of e.pisos) {
    for (const el of piso.elementos.filter((x) => x.tipo === 'MESA' && x.activo)) {
      const ped = pedidoPorMesa.get(el.id);
      const res = reservaPorMesa.get(el.id);
      const asientos = el.asientos ?? 4;
      let estado: EstadoMesaVivo = 'LIBRE';
      let pedido: MesaVivo['pedido'] = null;
      if (ped) {
        // Servida = entregada en mesa O pedido ya ENTREGADO (finalizado sin pasar por «entregado en mesa»): el cliente ya come
        estado = ped.cobro_mozo_en ? 'POR_COBRAR' : servida(ped) ? 'COMIENDO' : 'ESPERANDO';
        const delaReserva = e.reservas.find((r) => r.pedido_id === ped.id);
        const lineas = lineasVivas(ped);
        const personas = personasDeMesa({ reservaPersonas: delaReserva?.personas, esperaPersonas: ped.espera_personas, lineas, asientos });
        const bebidas = bebidasDe(lineas);
        pedido = {
          id: String(ped.id),
          codigo: ped.codigo,
          personas,
          bebidas,
          lineas,
          productos: ped.lineas.reduce((t, l) => t + (l.cantidad || 0), 0),
          minutos: minutosDesde(ped.pasa_cocina_en ?? ped.creado_en, ahora),
          areasPendientes: ped.comandas.filter((c) => c.estado !== 'DESPEJADA').map((c) => c.area.nombre),
          avatar: avatarDe(ped, e.avatares),
        };
      } else if (res) {
        estado = 'RESERVADA';
      }
      mesas.push({
        id: el.id,
        pisoId: piso.id,
        numero: el.numero,
        nombre: el.nombre || (el.numero ? `Mesa ${el.numero}` : 'Mesa'),
        asientos,
        estado,
        pedido,
        reserva: res ? { hora: horaLima(res.hora), nombre: nombreDePila(res.nombre) ?? '', personas: res.personas } : null,
      });
    }
  }

  // Carga de cocina por área: comandas aún sin despejar de los pedidos en cocina
  const porArea = new Map<string, number>();
  for (const p of cocina) for (const c of p.comandas) if (c.estado !== 'DESPEJADA') porArea.set(c.area.nombre, (porArea.get(c.area.nombre) ?? 0) + 1);

  const entregados = vivos.filter((p) => p.estado === 'ENTREGADO');
  const tiempos = vivos.filter((p) => p.pasa_cocina_en && p.listo_en).map((p) => Math.max(1, Math.round((p.listo_en!.getTime() - p.pasa_cocina_en!.getTime()) / 60000)));
  const ocupadas = mesas.filter((m) => m.pedido);

  return {
    generadoEn: ahora.toISOString(),
    cajaAbierta: e.cajaAbierta,
    pisos: e.pisos,
    mesas,
    caja: caja.map((p) => aPedidoVivo(p, ahora, e.avatares)),
    cocina: cocina.map((p) => aPedidoVivo(p, ahora, e.avatares)),
    despacho: despacho.map((p) => aPedidoVivo(p, ahora, e.avatares)),
    enReparto: enReparto.map((p) => aPedidoVivo(p, ahora, e.avatares, true)),
    reservas: proximas.slice(0, 12).map((r) => ({ hora: horaLima(r.hora), nombre: nombreDePila(r.nombre) ?? '', personas: r.personas, mesas: r.mesas.map((m) => m.nombre ?? '').filter(Boolean) })),
    cargaCocina: [...porArea.entries()].map(([area, pendientes]) => ({ area, pendientes })),
    conteos: {
      pedidosHoy: vivos.length,
      entregadosHoy: entregados.length,
      deliveryEntregadosHoy: entregados.filter((p) => p.modalidad === 'DELIVERY').length,
      mesasOcupadas: ocupadas.length,
      mesasTotal: mesas.length,
      personas: ocupadas.reduce((s, m) => s + (m.pedido!.personas ?? Math.min(m.asientos, Math.max(1, m.pedido!.bebidas > 0 ? m.pedido!.bebidas : 2))), 0),
      minutosCocinaPromedio: tiempos.length ? Math.round(tiempos.reduce((a, b) => a + b, 0) / tiempos.length) : null,
    },
    espera: e.espera ?? [],
    personal: e.personal ?? [],
  };
}

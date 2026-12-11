import { avisoStock, type UmbralesAvisoStock } from '@caprichos/compartido';
import { ErrorApi } from '../comun/api';
import { umbralesStockActuales } from './umbralesStock';
import { maximoMezclas, type SaborMezcla } from '../comun/saboresMezcla';
import type { LineaCarrito, ProductoCarta, SaborLinea } from './tipos';

/** Cada cuánto, como mínimo, la carta vuelve a pedirse al abrir el carrito o el checkout. */
export const INTERVALO_REFRESCO_STOCK_MS = 20_000;

export interface InfoStock {
  controlaStock: boolean;
  /** null: sin límite (no controlado o sin conteo de apertura hoy). */
  quedan: number | null;
  disponible: boolean;
  /** Solo con saboresConStock: stock de cada sabor (null = sin tope). */
  sabores?: Record<string, { nombre: string; disponible: boolean; quedan: number | null }>;
  /** Stock compartido entre sabores: el tope de la mezcla es el saldo del producto, no el de cada sabor. */
  compartido?: boolean;
}

/** Stock por productoId, tomado de la última carta cargada. */
export type InventarioCarta = Record<string, InfoStock>;

export interface ExcesoStock {
  productoId: string;
  nombre: string;
  pedidas: number;
  quedan: number;
  /** Con sabores: el exceso es de este sabor. */
  saborId?: string;
  saborNombre?: string;
}

export function infoStockDe(
  p: Pick<ProductoCarta, 'controlaStock' | 'quedan' | 'disponible'> & Partial<Pick<ProductoCarta, 'saboresConStock' | 'sabores' | 'stockCompartidoSabores'>>,
): InfoStock {
  const controla = p.controlaStock === true;
  const info: InfoStock = {
    controlaStock: controla,
    quedan: controla && typeof p.quedan === 'number' ? p.quedan : null,
    disponible: p.disponible,
  };
  if (p.stockCompartidoSabores === true) info.compartido = true;
  if (p.saboresConStock === true) {
    info.sabores = Object.fromEntries(
      (p.sabores ?? []).map((s) => [String(s.id), { nombre: s.nombre, disponible: s.disponible, quedan: s.quedan ?? null }]),
    );
  }
  return info;
}

/** Unidades por sabor que ya están en el carrito para un producto (todas sus líneas). */
export function saboresEnCarrito(lineas: LineaCarrito[], productoId: string): Record<string, number> {
  const suma: Record<string, number> = {};
  for (const l of lineas) {
    if (String(l.productoId) !== String(productoId)) continue;
    for (const s of l.sabores ?? []) suma[s.saborId] = (suma[s.saborId] ?? 0) + s.cantidad;
  }
  return suma;
}

/**
 * Sabores disponibles para una línea: el saldo de cada sabor menos lo que ya llevan las OTRAS líneas
 * del producto (la línea que se edita no se cuenta contra sí misma).
 */
export function saboresParaLinea(info: InfoStock, lineas: LineaCarrito[], productoId: string, lineaId?: string): SaborMezcla[] {
  const usadas: Record<string, number> = {};
  for (const l of lineas) {
    if (l.id === lineaId || String(l.productoId) !== String(productoId)) continue;
    for (const s of l.sabores ?? []) usadas[s.saborId] = (usadas[s.saborId] ?? 0) + s.cantidad;
  }
  return Object.entries(info.sabores ?? {}).map(([id, s]) => ({
    id,
    nombre: s.nombre,
    disponible: s.disponible,
    quedan: s.quedan === null ? null : Math.max(0, s.quedan - (usadas[id] ?? 0)),
  }));
}

/** Cuántas mezclas de `unidadesPorMezcla` unidades caben para esta línea; null sin límite. */
export function mezclasDisponibles(info: InfoStock, lineas: LineaCarrito[], productoId: string, unidadesPorMezcla: number, lineaId?: string): number | null {
  if (info.compartido && info.controlaStock && info.quedan !== null) {
    const otras = unidadesEnCarrito(lineas.filter((l) => l.id !== lineaId), productoId);
    return Math.max(0, Math.floor((info.quedan - otras) / Math.max(1, unidadesPorMezcla)));
  }
  return maximoMezclas(saboresParaLinea(info, lineas, productoId, lineaId), unidadesPorMezcla);
}

/** Líneas de mezcla cuyas unidades elegidas no suman lo que indica su tamaño × cantidad. */
export function lineasSaborIncompletas(lineas: LineaCarrito[]): LineaCarrito[] {
  return lineas.filter((l) => {
    if (l.unidadesPorMezcla === undefined) return false;
    const elegidas = (l.sabores ?? []).reduce((acc, s) => acc + s.cantidad, 0);
    return elegidas !== l.unidadesPorMezcla * l.cantidad;
  });
}

/** Texto de la mezcla de una línea: «2 Fresa · 3 Oreo · 1 Manjar». */
export function textoSabores(linea: LineaCarrito): string {
  return (linea.sabores ?? []).map((s) => `${s.cantidad} ${s.nombre ?? 'sabor'}`).join(' · ');
}

/** Mensaje junto a una línea cuyo sabor se agotó o bajó (409 o exceso). */
export function mensajeSaborQuedan(quedan: number, saborNombre: string): string {
  return quedan <= 0 ? `Ya no quedan ${saborNombre}` : `Solo quedan ${quedan} de ${saborNombre}`;
}

/** Aviso cariñoso de un exceso de stock (producto agotado o con menos de lo pedido). */
export function mensajeExceso(e: ExcesoStock, enCarrito = false): string {
  if (e.saborId) return mensajeSaborQuedan(e.quedan, e.saborNombre ?? 'este sabor');
  return e.quedan <= 0
    ? `Se nos acabó ${e.nombre} por hoy 🍩💛: quítalo de tu pedido para poder enviarlo`
    : enCarrito
      ? `Solo quedan ${e.quedan}: quita unidades de este producto`
      : `Solo quedan ${e.quedan} de ${e.nombre}`;
}

/**
 * Franja llamativa: «¡Última dona!», «¡Últimas 2!» o «¡Quedan solo 3, ya se acaban!» (hasta el umbral de franja).
 * `nombre` es el producto (para «¡Última dona!»). Null con 0, más unidades, o sin control.
 */
export function etiquetaUltimos(info: InfoStock, nombre?: string, umbrales: UmbralesAvisoStock = umbralesStockActuales()): string | null {
  const a = avisoStock({ controlaStock: info.controlaStock, quedan: info.quedan, nombre }, umbrales);
  return a?.tipo === 'franja' ? a.texto : null;
}

/** Texto discreto de la carta: «Quedan 4» pasada la franja y hasta el umbral de aviso. */
export function etiquetaQuedan(info: InfoStock, nombre?: string, umbrales: UmbralesAvisoStock = umbralesStockActuales()): string | null {
  const a = avisoStock({ controlaStock: info.controlaStock, quedan: info.quedan, nombre }, umbrales);
  return a?.tipo === 'quedan' ? a.texto : null;
}

/** Unidades que consume una línea: cantidad × unidades por mezcla (sabores) o por tamaño (1/2 docena = 6). */
export function unidadesDeLinea(l: { cantidad: number; unidadesPorMezcla?: number; unidadesTamano?: number }): number {
  return l.cantidad * (l.unidadesPorMezcla ?? l.unidadesTamano ?? 1);
}

/** Unidades del producto en todas sus líneas del carrito (varias líneas comparten el saldo; 1/2 docena = 6). */
export function unidadesEnCarrito(lineas: LineaCarrito[], productoId: string): number {
  return lineas.reduce((acc, l) => (String(l.productoId) === String(productoId) ? acc + unidadesDeLinea(l) : acc), 0);
}

/** Cuántas unidades más se pueden agregar (saldo menos lo que ya va en el carrito); null si no tiene límite. */
export function topeAgregable(info: InfoStock | undefined, enCarrito: number): number | null {
  if (!info || !info.controlaStock || info.quedan === null) return null;
  return Math.max(0, info.quedan - enCarrito);
}

/** Cuántas veces cabe un tamaño de `unidades` en lo que queda; null si no tiene límite. 0 = ese tamaño no cabe. */
export function topeTamano(info: InfoStock | undefined, enCarrito: number, unidades: number): number | null {
  const libres = topeAgregable(info, enCarrito);
  return libres === null ? null : Math.floor(libres / Math.max(1, unidades));
}

/** Productos del carrito cuya suma supera lo que queda (el saldo cambió desde que se agregaron). */
export function excesosDeStock(lineas: LineaCarrito[], inventario: InventarioCarta): ExcesoStock[] {
  const salida: ExcesoStock[] = [];
  const vistos = new Set<string>();
  for (const l of lineas) {
    const id = String(l.productoId);
    const info = inventario[id];
    if (!info || vistos.has(id)) continue;
    vistos.add(id);
    if (info.sabores) {
      // con sabores, el tope es por sabor: cada sabor que pasa de lo que queda es un exceso
      const usadas = saboresEnCarrito(lineas, id);
      for (const [saborId, pedidas] of Object.entries(usadas)) {
        const sabor = info.sabores[saborId];
        // un sabor marcado no disponible cuenta como 0 aunque no tenga tope numérico
        const tope = sabor ? (sabor.disponible ? sabor.quedan : 0) : null;
        if (sabor && tope !== null && pedidas > tope) {
          salida.push({ productoId: id, nombre: l.nombre, pedidas, quedan: tope, saborId, saborNombre: sabor.nombre });
        }
      }
      continue;
    }
    // agotado a mano (sin conteo) también deja el producto fuera: cuenta como 0
    const tope = !info.disponible ? 0 : info.controlaStock ? info.quedan : null;
    if (tope === null) continue;
    const pedidas = unidadesEnCarrito(lineas, id);
    if (pedidas > tope) salida.push({ productoId: id, nombre: l.nombre, pedidas, quedan: tope });
  }
  return salida;
}

/** Recorta las líneas de un producto para que sumen como mucho `maximo`, quitando desde la última; las de 0 salen. */
/** Unidades para llevar acotadas a 0..cantidad (entero). */
export function acotarLlevar(llevar: number, cantidad: number): number {
  return Math.min(Math.max(0, Math.trunc(Number(llevar)) || 0), Math.max(0, Math.trunc(Number(cantidad)) || 0));
}

export function recortarLineasProducto(lineas: LineaCarrito[], productoId: string, maximo: number): LineaCarrito[] {
  // `maximo` son unidades (no tamaños): una línea de 1/2 docena consume 6 por cada cantidad
  let restan = Math.max(0, maximo);
  const nuevas: LineaCarrito[] = [];
  for (const l of lineas) {
    if (String(l.productoId) !== String(productoId)) {
      nuevas.push(l);
      continue;
    }
    const porCantidad = unidadesDeLinea({ ...l, cantidad: 1 });
    const cantidad = Math.min(l.cantidad, Math.floor(restan / porCantidad));
    restan -= cantidad * porCantidad;
    if (cantidad === 0) continue;
    if (cantidad === l.cantidad) {
      nuevas.push(l);
      continue;
    }
    nuevas.push({
      ...l,
      cantidad,
      llevar: acotarLlevar(l.llevar, cantidad),
      subtotal: Number((l.precioUnitario * cantidad).toFixed(2)),
      unidades: l.unidades?.slice(0, cantidad),
      sabores: l.sabores && l.unidadesPorMezcla !== undefined ? recortarSaboresAlTotal(l.sabores, l.unidadesPorMezcla * cantidad) : l.sabores,
    });
  }
  return nuevas;
}

/** Lee el 409 STOCK_INSUFICIENTE del servidor ({ codigo, mensaje, productoId, quedan }). */
export function stockInsuficienteDe(err: unknown): { productoId: string | null; quedan: number; mensaje: string } | null {
  if (!(err instanceof ErrorApi) || err.codigo !== 'STOCK_INSUFICIENTE') return null;
  const d = (err.detalles ?? {}) as { productoId?: unknown; quedan?: unknown };
  const quedan = Number(d.quedan);
  return {
    productoId: d.productoId != null ? String(d.productoId) : null,
    quedan: Number.isFinite(quedan) ? Math.max(0, Math.floor(quedan)) : 0,
    mensaje: err.message,
  };
}

/** Sabor rechazado por el servidor: 409 SABOR_AGOTADO o STOCK_INSUFICIENTE con saborId. */
export function saborRechazadoDe(err: unknown): { productoId: string; saborId: string; saborNombre: string; quedan: number } | null {
  if (!(err instanceof ErrorApi) || (err.codigo !== 'SABOR_AGOTADO' && err.codigo !== 'STOCK_INSUFICIENTE')) return null;
  const d = (err.detalles ?? {}) as { productoId?: unknown; saborId?: unknown; saborNombre?: unknown; quedan?: unknown };
  if (d.saborId == null) return null;
  const quedan = err.codigo === 'SABOR_AGOTADO' ? 0 : Number(d.quedan);
  return {
    productoId: String(d.productoId ?? ''),
    saborId: String(d.saborId),
    saborNombre: typeof d.saborNombre === 'string' && d.saborNombre ? d.saborNombre : 'este sabor',
    quedan: Number.isFinite(quedan) ? Math.max(0, Math.floor(quedan)) : 0,
  };
}

/** Al bajar la cantidad de una mezcla, quita sabores desde el último hasta cuadrar con el nuevo total. */
export function recortarSaboresAlTotal(sabores: SaborLinea[], total: number): SaborLinea[] {
  let restan = Math.max(0, total);
  const salida: SaborLinea[] = [];
  for (const s of sabores) {
    const cantidad = Math.min(s.cantidad, restan);
    restan -= cantidad;
    if (cantidad > 0) salida.push({ ...s, cantidad });
  }
  return salida;
}

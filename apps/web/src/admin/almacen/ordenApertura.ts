/** Orden personal de la apertura: categorías (por nombre) y productos de cada categoría (por productoId). */
export interface OrdenApertura {
  categorias: string[];
  productos: Record<string, string[]>;
}
export const CLAVE_ORDEN_APERTURA = 'almacen.apertura.orden';
export const ORDEN_VACIO: OrdenApertura = { categorias: [], productos: {} };

const listaTextos = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x !== ''))] : [];

/** Deja pasar solo la forma válida; cualquier otra cosa vale como «sin orden guardado». */
export function normalizarOrden(v: unknown): OrdenApertura {
  if (!v || typeof v !== 'object') return ORDEN_VACIO;
  const o = v as { categorias?: unknown; productos?: unknown };
  const productos: Record<string, string[]> = {};
  if (o.productos && typeof o.productos === 'object' && !Array.isArray(o.productos)) {
    for (const [cat, ids] of Object.entries(o.productos)) productos[cat] = listaTextos(ids);
  }
  return { categorias: listaTextos(o.categorias), productos };
}

/** Los de `orden` primero (en ese orden); lo que no esté va al final en su orden original; lo que ya no exista se ignora. */
export function ordenarPor<T>(items: T[], clave: (t: T) => string, orden: string[]): T[] {
  const pos = new Map(orden.map((k, i) => [k, i]));
  const fin = orden.length;
  return items
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (pos.get(clave(a.t)) ?? fin) - (pos.get(clave(b.t)) ?? fin) || a.i - b.i)
    .map((x) => x.t);
}

/** Mueve `clave` una posición (-1 sube, 1 baja) dentro de `claves` (ya en el orden mostrado). */
export function mover(claves: string[], clave: string, delta: -1 | 1): string[] {
  const i = claves.indexOf(clave);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= claves.length) return claves;
  const r = [...claves];
  [r[i], r[j]] = [r[j], r[i]];
  return r;
}

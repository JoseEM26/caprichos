/**
 * Operación del salón (funciones puras, sin three): prioridad de las tareas de los meseros, reparto de motos entre pedidos
 * en reparto, chip del repartidor, grupos de la lista de espera y quién del personal tiene su mesero en escena.
 */
import { primerNombre } from './frases';

/* ---------- Cola de los meseros ---------- */
export type TipoTarea = 'pedido' | 'llevar' | 'delivery' | 'cuenta' | 'tomar' | 'limpiar';
/** Primero lo que ya espera en despacho, luego las cuentas, tomar pedido y al final limpiar. */
const RANGO: Record<TipoTarea, number> = { pedido: 0, llevar: 0, delivery: 0, cuenta: 1, tomar: 2, limpiar: 3 };

/** Índice (dentro de `c`) de la tarea a atender: menor rango, luego más espera, luego la más antigua. -1 si no hay. */
export function elegirTarea(c: Array<{ tipo: TipoTarea; espera: number }>): number {
  let mejor = -1;
  c.forEach((x, i) => {
    if (mejor < 0) { mejor = i; return; }
    const m = c[mejor];
    if (RANGO[x.tipo] < RANGO[m.tipo] || (RANGO[x.tipo] === RANGO[m.tipo] && x.espera > m.espera)) mejor = i;
  });
  return mejor;
}

/* ---------- Motos y repartidores ---------- */
export const MAX_MOTOS = 3;
export const MAX_MOTOS_LIGERO = 1;
export interface VistaSlot { codigo: string | null; ocupado: boolean }

/**
 * Una moto por pedido en reparto. `pedidos` son los códigos en reparto; `vigentes` los que aún justifican tener la moto fuera
 * (en reparto o recién entregados al repartidor y todavía en despacho). Un casillero ocupado (entregando o en movimiento) no se toca.
 */
export function repartirMotos(slots: VistaSlot[], pedidos: string[], vigentes: Set<string>): { asignar: Array<[number, string]>; liberar: number[] } {
  const liberar: number[] = [];
  const usados = new Set<string>();
  slots.forEach((s, k) => {
    if (s.codigo === null) return;
    if (!vigentes.has(s.codigo) && !s.ocupado) liberar.push(k); else usados.add(s.codigo);
  });
  const libres = slots.map((s, k) => (s.codigo === null && !s.ocupado ? k : -1)).filter((k) => k >= 0);
  const asignar: Array<[number, string]> = [];
  for (const cod of pedidos) {
    if (usados.has(cod) || !libres.length) continue;
    asignar.push([libres.shift()!, cod]);
    usados.add(cod);
  }
  return { asignar, liberar };
}

export interface EstadoSlot { estado: 'parqueada' | 'ruta'; ocupado: boolean; codigo: string | null }
/** Qué repartidor recibe la caja de Capri: uno parqueado y libre, uno nuevo si cabe, o uno que está fuera (se le llama de vuelta). */
export function elegirSlotEntrega(slots: EstadoSlot[], max: number): { k: number } | 'nuevo' {
  const libre = slots.findIndex((s) => s.estado === 'parqueada' && !s.ocupado && s.codigo === null);
  if (libre >= 0) return { k: libre };
  if (slots.length < max) return 'nuevo';
  const fuera = slots.findIndex((s) => !s.ocupado && s.estado === 'ruta');
  return { k: fuera >= 0 ? fuera : 0 };
}

export const nombreRepartidor = (p: { repartidor?: string | null } | undefined, personal: Array<{ nombre: string; rol: string }> | undefined, idx: number): string =>
  primerNombre(p?.repartidor) ?? primerNombre((personal ?? []).filter((x) => x.rol === 'REPARTIDOR')[idx]?.nombre) ?? 'Repartidor';

/** Texto y estado del chip de un repartidor: «Luis · CP-904 · 12 / 20 min»; pasa a `tarde` si supera la ETA. */
export function chipReparto(o: { nombre: string; codigo: string; minutosEnRuta?: number | null; etaMin?: number | null }): { texto: string; estado: 'ok' | 'tarde' } {
  const m = o.minutosEnRuta ?? null, e = o.etaMin ?? null;
  const tiempo = m !== null ? (e !== null ? ` · ${m} / ${e} min` : ` · ${m} min`) : e !== null ? ` · ETA ${e} min` : '';
  return { texto: `${o.nombre} · ${o.codigo}${tiempo}`, estado: m !== null && e !== null && m > e ? 'tarde' : 'ok' };
}

/* ---------- Lista de espera ---------- */
export interface GrupoEsperaVista { clave: string; mostrar: number; total: number; texto: string }
export const ESPERA_TOPE = { personas: 6, grupos: 4 };
export const ESPERA_TOPE_LIGERO = { personas: 3, grupos: 2 };

/** Grupos de pie junto a la entrada: un cliente por persona, con tope de personas y de grupos. «Esperan mesa · 15 min · Lucía ×3». */
export function gruposEspera(espera: Array<{ personas: number; minutos: number; nombre: string | null }> | undefined, tope = ESPERA_TOPE): GrupoEsperaVista[] {
  const res: GrupoEsperaVista[] = [];
  const vistas = new Map<string, number>();
  let quedan = tope.personas;
  for (const g of espera ?? []) {
    if (res.length >= tope.grupos || quedan <= 0) break;
    const total = Math.max(1, Math.floor(g.personas));
    const nombre = primerNombre(g.nombre);
    const base = `${nombre ?? ''}|${total}`;
    const n = (vistas.get(base) ?? 0) + 1; vistas.set(base, n);
    const mostrar = Math.min(total, quedan); quedan -= mostrar;
    const partes = ['Esperan mesa', `${Math.max(0, Math.round(g.minutos))} min`, `${nombre ?? ''}${total > 1 ? (nombre ? ' ' : '') + '×' + total : ''}`.trim()].filter(Boolean);
    res.push({ clave: `${base}|${n}`, mostrar, total, texto: partes.join(' · ') });
  }
  return res;
}

/* ---------- Meseros según el personal en turno ---------- */
export const MAX_MESEROS_EXTRA = 3;
export const MAX_MESEROS_EXTRA_LIGERO = 1;
/** Nombres de pila de los mozos en turno (sin repetir, sin «Capri», con tope) y qué agregar o quitar frente a los que hay. */
export function diffPersonal(actuales: string[], personal: Array<{ nombre: string; rol: string }> | undefined, max: number): { agregar: string[]; quitar: string[] } {
  const deseados: string[] = [];
  for (const p of personal ?? []) {
    const n = p.rol === 'MOZO' ? primerNombre(p.nombre) : null;
    if (n && n.toLowerCase() !== 'capri' && !deseados.includes(n) && deseados.length < max) deseados.push(n);
  }
  return { agregar: deseados.filter((n) => !actuales.includes(n)), quitar: actuales.filter((n) => !deseados.includes(n)) };
}

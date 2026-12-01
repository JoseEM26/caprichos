import * as THREE from 'three';
import { liberar, type Ctx } from './base';
import { esBebida, type LineaVivo, type TipoProducto } from '../salonVivoApi';

/**
 * Productos de la escena: una pieza 3D sencilla por TIPO de producto y el reparto de lo pedido entre los clientes.
 * La parte de «qué» es pura (sin three) y se prueba aparte; abajo van las que dibujan.
 */
export const MARCA = { navy: '#0B2C3E', crema: '#FBF4EC', naranja: '#E67929', dorado: '#D99E39' } as const;

export type Pieza = 'vaso_alto' | 'vaso_hielo' | 'vaso_frozen' | 'taza' | 'waffle' | 'panqueques' | 'dona' | 'salado' | 'torta' | 'combo' | 'plato';

/** Qué pieza se dibuja por tipo (BEBIDA genérica = vaso con hielo). */
export const PIEZA_DE_TIPO: Record<TipoProducto, Pieza> = {
  FRAPPE: 'vaso_alto', ICED: 'vaso_hielo', FROZEN: 'vaso_frozen', CALIENTE: 'taza', BEBIDA: 'vaso_hielo',
  WAFFLE: 'waffle', PANQUEQUE: 'panqueques', DONA: 'dona', SALADO: 'salado', POSTRE: 'torta', COMBO: 'combo', OTRO: 'plato',
};
export const piezaDeTipo = (t: TipoProducto): Pieza => PIEZA_DE_TIPO[t] ?? 'plato';
/** Solo lo caliente echa vapor. */
export const echaVapor = (t: TipoProducto) => t === 'CALIENTE';

export const MAX_BANDEJA = 8;
export interface Reparto { bebida: TipoProducto | null; plato: TipoProducto | null }

interface Unidad { tipo: TipoProducto; para: string | null }
const unidades = (lineas: LineaVivo[]): Unidad[] =>
  lineas.flatMap((l) => Array.from({ length: Math.max(0, Math.floor(l.cantidad)) }, (_, k) => ({ tipo: l.tipo, para: l.para[k] ?? null })));

/** Tipos (uno por unidad) de lo que lleva la bandeja o bolsa, con tope. Un combo cuenta como una pieza. */
export function tiposDeLineas(lineas: LineaVivo[], tope = MAX_BANDEJA): TipoProducto[] {
  return unidades(lineas).map((u) => u.tipo).slice(0, tope);
}

/**
 * Reparte lo pedido: a cada cliente SU bebida y SU plato (una de cada, a lo más). Quien tiene «Para» recibe lo suyo;
 * lo demás llena en orden los huecos que queden. Lo que sobra (más bebidas que personas) no se dibuja.
 */
export function planServicio(lineas: LineaVivo[], personas: number): Reparto[] {
  const n = Math.max(1, personas);
  const plan: Reparto[] = Array.from({ length: n }, () => ({ bebida: null, plato: null }));
  const nombres: string[] = [];
  for (const l of lineas) for (const p of l.para) if (!nombres.includes(p)) nombres.push(p);
  const sueltas: Unidad[] = [];
  for (const u of unidades(lineas)) {
    const campo = esBebida(u.tipo) ? 'bebida' : 'plato';
    const i = u.para ? nombres.indexOf(u.para) % n : -1;
    if (i >= 0 && !plan[i][campo]) plan[i][campo] = u.tipo; else sueltas.push(u);
  }
  for (const u of sueltas) {
    const campo = esBebida(u.tipo) ? 'bebida' : 'plato';
    const hueco = plan.find((r) => !r[campo]);
    if (hueco) hueco[campo] = u.tipo;
  }
  return plan;
}

/** Minutos que dura comer o beber lo servido; pasado ese tiempo queda el mínimo. */
export const MIN_CONSUMO = 20;
export const NIVEL_MIN = 0.12;
/** Nivel (1 = recién servido, NIVEL_MIN = casi vacío) según los minutos desde que se sirvió. Puro. */
export function nivelConsumo(minutosDesdeServido: number, total = MIN_CONSUMO): number {
  const m = Number.isFinite(minutosDesdeServido) ? Math.max(0, minutosDesdeServido) : 0;
  return Math.max(NIVEL_MIN, Math.min(1, 1 - m / total));
}

// ---- dibujo ----
type G = THREE.Group;

/** Dibuja una pieza en `padre` (y = 0 es la mesa o la bandeja). Devuelve la altura donde sube el vapor. */
export function dibujarProducto(ctx: Ctx, tipo: TipoProducto, padre: THREE.Object3D, x: number, y: number, z: number, esc = 1): number {
  const { M, malla } = ctx;
  const g: G = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(esc); padre.add(g);
  const cil = (rs: number, ri: number, h: number, c: string, py: number, px = 0, pz = 0, o?: THREE.MeshStandardMaterialParameters) =>
    malla(new THREE.CylinderGeometry(rs, ri, h, 14), M(c, o), px, py + h / 2, pz, g);
  const plato = () => cil(0.11, 0.11, 0.015, '#FFFFFF', 0);
  const p = piezaDeTipo(tipo);
  g.userData.pieza = p; g.userData.bebida = esBebida(tipo);
  let alto = 0.17;
  switch (p) {
    case 'vaso_alto':
      cil(0.055, 0.045, 0.19, MARCA.crema, 0, 0, 0, { transparent: true, opacity: 0.9 });
      cil(0.055, 0.055, 0.04, '#FFFFFF', 0.19); // crema batida
      malla(new THREE.SphereGeometry(0.035, 10, 8), M('#FFFFFF'), 0, 0.245, 0, g);
      cil(0.008, 0.008, 0.16, MARCA.naranja, 0.15, 0.025, 0); alto = 0.27; break;
    case 'vaso_hielo':
      cil(0.055, 0.045, 0.17, MARCA.dorado, 0, 0, 0, { transparent: true, opacity: 0.85 });
      for (const [hx, hz] of [[-0.02, 0.01], [0.02, -0.01], [0, 0.03]]) malla(new THREE.BoxGeometry(0.035, 0.035, 0.035), M('#E8F4FA', { transparent: true, opacity: 0.8 }), hx, 0.17, hz, g);
      cil(0.008, 0.008, 0.2, MARCA.navy, 0.05, 0.025, 0); break;
    case 'vaso_frozen':
      cil(0.055, 0.045, 0.16, '#C9E6F2', 0, 0, 0, { transparent: true, opacity: 0.9 });
      cil(0.05, 0.055, 0.05, '#E8F4FA', 0.16); alto = 0.22; break;
    case 'taza':
      cil(0.06, 0.045, 0.09, '#FFFFFF', 0); cil(0.05, 0.05, 0.01, '#5B3A29', 0.085);
      malla(new THREE.TorusGeometry(0.03, 0.008, 6, 12), M('#FFFFFF'), 0.065, 0.05, 0, g); alto = 0.1; break;
    case 'waffle':
      plato(); cil(0.085, 0.085, 0.03, MARCA.dorado, 0.015);
      malla(new THREE.BoxGeometry(0.05, 0.04, 0.05), M('#8B1E3F'), 0, 0.06, 0, g); // fruta
      cil(0.03, 0.03, 0.012, '#FFFFFF', 0.045, 0.04, 0.03); alto = 0.1; break;
    case 'panqueques':
      plato(); for (let i = 0; i < 4; i++) cil(0.075, 0.075, 0.018, i % 2 ? '#C9874A' : MARCA.dorado, 0.015 + i * 0.018);
      cil(0.05, 0.05, 0.01, '#8A4B14', 0.087); alto = 0.11; break; // miel
    case 'dona':
      plato(); malla(new THREE.TorusGeometry(0.055, 0.022, 8, 16), M('#F0A8C0'), 0, 0.04, 0, g).rotation.x = Math.PI / 2; alto = 0.08; break;
    case 'salado':
      plato(); { const c = malla(new THREE.TorusGeometry(0.06, 0.03, 8, 14, Math.PI * 1.4), M('#D9A24E'), 0, 0.045, 0, g); c.rotation.x = Math.PI / 2; } alto = 0.09; break;
    case 'torta':
      plato(); malla(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 3), M(MARCA.crema), 0, 0.05, 0, g);
      malla(new THREE.SphereGeometry(0.02, 8, 6), M('#B22234'), 0, 0.1, 0, g); alto = 0.12; break;
    case 'combo':
      plato(); cil(0.04, 0.032, 0.11, MARCA.naranja, 0.015, -0.05, 0.02); cil(0.04, 0.04, 0.04, '#C9874A', 0.015, 0.05, -0.02); alto = 0.14; break;
    default:
      plato(); cil(0.06, 0.06, 0.05, '#C9874A', 0.015);
  }
  g.children.forEach((h) => { h.userData.y0 = h.position.y; h.userData.x0 = h.position.x; h.userData.z0 = h.position.z; });
  return y + alto * esc;
}

/**
 * Baja el nivel de la bebida o «vacía» el plato de una pieza dibujada por `dibujarProducto` (1 = recién servido).
 * Vaso: el vaso se acorta y lo de arriba baja con el nivel; taza: baja el café; plato: la comida (todo menos el plato) se achica.
 */
export function aplicarConsumo(g: THREE.Object3D, nivel: number) {
  const pieza = g.userData.pieza as Pieza | undefined;
  if (!pieza) return;
  const [primero, ...resto] = g.children;
  if (!primero) return;
  if (pieza === 'taza') { if (resto[0]) resto[0].position.y = (resto[0].userData.y0 as number) - 0.05 * (1 - nivel); return; }
  if (g.userData.bebida) {
    const h = (primero as THREE.Mesh).geometry instanceof THREE.CylinderGeometry ? ((primero as THREE.Mesh).geometry as THREE.CylinderGeometry).parameters.height : 0.17;
    primero.scale.y = nivel; primero.position.y = (primero.userData.y0 as number) * nivel;
    for (const o of resto) o.position.y = (o.userData.y0 as number) - h * (1 - nivel);
    return;
  }
  const BASE = 0.015; // sobre el plato
  for (const o of resto) {
    o.scale.setScalar(nivel);
    o.position.set((o.userData.x0 as number) * nivel, BASE + ((o.userData.y0 as number) - BASE) * nivel, (o.userData.z0 as number) * nivel);
  }
}

/** Bandeja de Capri: exactamente las piezas del pedido que entrega (la base, primer hijo, queda). */
export function ponerPiezasBandeja(ctx: Ctx, b: THREE.Group, tipos: TipoProducto[]) {
  for (const h of [...b.children].slice(1)) { b.remove(h); liberar(h); }
  const n = tipos.length;
  tipos.forEach((t, i) => {
    const a = (i / Math.max(1, n)) * Math.PI * 2, r = n <= 1 ? 0 : n <= 4 ? 0.11 : 0.15;
    dibujarProducto(ctx, t, b, Math.cos(a) * r, 0.015, Math.sin(a) * r, n > 4 ? 0.6 : 0.8);
  });
}

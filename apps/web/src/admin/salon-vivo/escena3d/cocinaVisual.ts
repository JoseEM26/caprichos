import * as THREE from 'three';
import { liberar, type Ctx, type Etq } from './base';
import type { Local, ZonaCocina } from './local';
import type { Sonido } from './sonido';
import { claveArea } from './planoAEscena';
import { dibujarProducto } from './productos3d';
import type { LineaVivo, PedidoVivo, SalonVivo, TipoProducto } from '../salonVivoApi';

/**
 * Cocina visual: riel de comandas por zona, platos listos en el pase, animación por área,
 * nombres de los cocineros reales y el ritmo de cada área. Todo se dibuja con lo que ya hay en `local`.
 */
export interface CocinaVisual {
  /** Se llama en cada refresco de datos. */
  aplicar(d: SalonVivo): void;
  /** Se llama en cada cuadro. */
  paso(t: number, dt: number): void;
  destruir(): void;
}

export const UMBRAL_ROJO = 15; // mismo umbral que UMBRAL_DEMORA del director
export const UMBRAL_AMBAR = 8;
export const MAX_TICKETS = 6;
export const MAX_PASE = 6;

export type SemaforoTicket = 'verde' | 'ambar' | 'rojo';
const COLORES: Record<SemaforoTicket, string> = { verde: '#2DBE60', ambar: '#E8A317', rojo: '#D6342C' };

export const colorTicket = (minutos: number): SemaforoTicket => (minutos >= UMBRAL_ROJO ? 'rojo' : minutos >= UMBRAL_AMBAR ? 'ambar' : 'verde');

const ZONAS_CON_NOMBRE = ['BEBID', 'SALAD', 'POSTR', 'LAVAD'];
/** ¿El nombre de área del pedido pertenece a la zona de clave `clave`? La zona general (COCIN) recoge lo que no tiene zona propia. */
export const areaEsDeZona = (nombre: string | null | undefined, clave: string) => {
  const k = claveArea(nombre ?? '');
  return clave === 'COCIN' ? !ZONAS_CON_NOMBRE.includes(k) : k === clave;
};

export interface TicketArea { codigo: string; minutos: number; lineas: LineaVivo[] }

/** Pedidos con esa área todavía pendiente, el más demorado primero, con solo las líneas de la zona. */
export function ticketsDeArea(d: Pick<SalonVivo, 'cocina'>, clave: string): TicketArea[] {
  const res: TicketArea[] = [];
  for (const p of d.cocina ?? []) {
    if (!p.areas.some((a) => a.estado === 'PENDIENTE' && areaEsDeZona(a.nombre, clave))) continue;
    const propias = (p.lineas ?? []).filter((l) => areaEsDeZona(l.area, clave) && l.listas < l.cantidad);
    res.push({ codigo: p.codigo, minutos: p.minutos, lineas: propias });
  }
  return res.sort((a, b) => b.minutos - a.minutos);
}

export interface PiezaPase { clave: string; tipo: TipoProducto }

/** Platos/bebidas ya listos que esperan en el pase: un área LISTA de un pedido en cocina, o el pedido ya en despacho. */
export function piezasPase(d: Pick<SalonVivo, 'cocina' | 'despacho'>, tope = MAX_PASE): PiezaPase[] {
  const res: PiezaPase[] = [];
  const mete = (p: PedidoVivo, area: string | null) => {
    const l = (p.lineas ?? []).find((x) => (area === null || claveArea(x.area ?? '') === claveArea(area)) && !res.some((r) => r.clave === `${p.codigo}|${x.tipo}`));
    if (l) res.push({ clave: `${p.codigo}|${l.tipo}`, tipo: l.tipo });
  };
  for (const p of d.cocina ?? []) for (const a of p.areas) if (a.estado === 'LISTA') mete(p, a.nombre);
  for (const p of d.despacho ?? []) mete(p, null);
  return res.slice(0, tope);
}

const nombrePila = (n: string) => n.trim().split(/\s+/)[0] ?? '';

/** Texto del ritmo de un área: «N en preparación · promedio X min» (o libre). */
export function textoRitmo(n: number, promedio: number | null | undefined) {
  if (!n) return 'libre';
  return `${n} en preparación${promedio ? ` · promedio ${Math.round(promedio)} min` : ''}`;
}

interface Ticket { malla: THREE.Mesh; mat: THREE.MeshBasicMaterial; firma: string; rojo: boolean }
interface ZonaVis {
  z: ZonaCocina; riel: THREE.Group; tickets: Ticket[]; mas: Etq | null; ritmo: Etq | null; nombres: Etq[];
  anim: THREE.Object3D[]; vapor: THREE.Mesh[]; brillo: THREE.MeshStandardMaterial | null; nTickets: number; activa: boolean;
}

function dibujarTicket(g: CanvasRenderingContext2D, w: number, h: number, t: TicketArea) {
  g.fillStyle = '#FBF4EC'; g.fillRect(0, 0, w, h);
  g.fillStyle = COLORES[colorTicket(t.minutos)]; g.fillRect(0, 0, w, 30);
  g.fillStyle = '#fff'; g.font = '800 20px sans-serif'; g.textBaseline = 'middle';
  g.fillText(t.codigo, 8, 16); g.textAlign = 'right'; g.fillText(`${Math.round(t.minutos)}m`, w - 8, 16); g.textAlign = 'left';
  g.fillStyle = '#0B2C3E'; g.font = '700 15px sans-serif';
  const ls = t.lineas.slice(0, 5);
  ls.forEach((l, i) => g.fillText(`${l.cantidad}× ${l.nombre}`.slice(0, 15), 8, 50 + i * 20));
  if (t.lineas.length > ls.length) g.fillText(`+${t.lineas.length - ls.length} más`, 8, 50 + ls.length * 20);
}

export function crearCocinaVisual(ctx: Ctx, local: Local, _sonido: Sonido): CocinaVisual {
  const { escena, M, malla, caja, etiqueta, quitarEtiqueta, texCanvas } = ctx;
  const raiz = new THREE.Group(); escena.add(raiz);
  const geoTicket = new THREE.PlaneGeometry(0.3, 0.38);
  const vis: ZonaVis[] = [];
  const paseGrupo = new THREE.Group(); raiz.add(paseGrupo);
  let clavesPase = '';
  let rojoT = 0;

  const mover = !ctx.reducir;
  const humoOk = !ctx.ligero && !ctx.reducir;

  for (const z of local.zonas.values()) {
    if (z.cx === undefined || z.norte === undefined) continue;
    if (z.area === 'LAVADERO' || z.area === 'DESPACHO') continue;
    const riel = new THREE.Group(); raiz.add(riel);
    const w = Math.max(1.5, (z.w ?? 3) - 0.4);
    caja(w, 0.03, 0.03, M('#C9D2D8', { metalness: 0.8, roughness: 0.3 }), z.cx, 2.05, z.norte + 0.12, riel);
    const pos = z.etq.pos instanceof THREE.Vector3 ? z.etq.pos : z.etq.pos.position;
    const ritmo = etiqueta('sv-etq sv-etq-area cv-ritmo', new THREE.Vector3(pos.x, 0, pos.z), 0.95); ritmo.visible = false;
    ritmo.el.style.cssText = 'font:700 10px sans-serif;padding:2px 7px;border-radius:8px;background:#0B2C3E;color:#FBF4EC;';
    const zv: ZonaVis = { z, riel, tickets: [], mas: null, ritmo, nombres: [], anim: [], vapor: [], brillo: null, nTickets: 0, activa: false };
    decorar(zv);
    vis.push(zv);
  }

  /** Piezas animadas por área; el humo de la plancha ya lo dibuja el motor con local.humos. */
  function decorar(zv: ZonaVis) {
    const { z } = zv, cx = z.cx!, zb = z.norte! + 0.4, mitad = (z.w ?? 3) / 2;
    if (z.area === 'BEBIDAS') {
      const lic = new THREE.Group(); lic.position.set(cx + mitad * 0.25, 0.97, zb); zv.riel.add(lic);
      malla(new THREE.CylinderGeometry(0.1, 0.07, 0.07, 12), M('#1C1C22'), 0, 0.035, 0, lic);
      malla(new THREE.CylinderGeometry(0.09, 0.07, 0.26, 12), new THREE.MeshStandardMaterial({ color: 0xE8F6FF, transparent: true, opacity: 0.45 }), 0, 0.2, 0, lic);
      const aspa = malla(new THREE.BoxGeometry(0.16, 0.012, 0.02), M('#C9D2D8', { metalness: 0.8 }), 0, 0.12, 0, lic);
      zv.anim.push(aspa);
      if (humoOk) for (let i = 0; i < 3; i++) {
        const v = malla(new THREE.SphereGeometry(0.05, 6, 5), new THREE.MeshBasicMaterial({ color: 0xFFFFFF, transparent: true, opacity: 0.35 }), cx - mitad * 0.62 + i * 0.08, 1.6, zb - 0.18, zv.riel);
        v.castShadow = false; v.visible = false; zv.vapor.push(v);
      }
    } else if (z.area === 'SALADOS') {
      zv.brillo = M('#7A1B12', { emissive: 0xD6342C, emissiveIntensity: 0 });
      caja(1.3, 0.015, 0.42, zv.brillo, cx - mitad * 0.5, 0.985, z.norte! + 0.35, zv.riel);
    } else if (z.area === 'POSTRES') {
      const bolsa = new THREE.Group(); bolsa.position.set(cx + mitad * 0.1, 0.97, zb); zv.riel.add(bolsa);
      malla(new THREE.ConeGeometry(0.07, 0.2, 10), M('#FBF4EC'), 0, 0.12, 0, bolsa);
      for (let i = 0; i < 3; i++) malla(new THREE.TorusGeometry(0.06 - i * 0.012, 0.022, 6, 12), M('#FDEEF3'), 0.22, 0.03 + i * 0.04, 0, bolsa).rotation.x = Math.PI / 2;
      zv.anim.push(bolsa);
    }
  }

  function ponerTickets(zv: ZonaVis, lista: TicketArea[]) {
    const { z } = zv;
    const w = Math.max(1.5, (z.w ?? 3) - 0.4), paso = Math.min(0.34, (w - 0.3) / (MAX_TICKETS - 1 || 1));
    const mostrar = lista.slice(0, MAX_TICKETS);
    const x0 = z.cx! - (paso * (mostrar.length - 1)) / 2;
    while (zv.tickets.length > mostrar.length) { const t = zv.tickets.pop()!; zv.riel.remove(t.malla); liberar(t.malla); }
    mostrar.forEach((t, i) => {
      const firma = `${t.codigo}|${colorTicket(t.minutos)}|${Math.round(t.minutos)}|${t.lineas.map((l) => l.cantidad + l.nombre).join(',')}`;
      let tk = zv.tickets[i];
      if (!tk) {
        const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true });
        const m = new THREE.Mesh(geoTicket, mat); zv.riel.add(m);
        tk = { malla: m, mat, firma: '', rojo: false }; zv.tickets.push(tk);
      }
      tk.malla.position.set(x0 + i * paso, 1.84, z.norte! + 0.13);
      if (tk.firma !== firma) {
        tk.mat.map?.dispose();
        tk.mat.map = texCanvas(128, 160, (g, cw, ch) => dibujarTicket(g, cw, ch, t));
        tk.mat.needsUpdate = true; tk.firma = firma;
      }
      tk.rojo = colorTicket(t.minutos) === 'rojo';
    });
    const resto = lista.length - mostrar.length;
    if (resto > 0) {
      if (!zv.mas) { zv.mas = etiqueta('sv-etq cv-mas', new THREE.Vector3(z.cx! + w / 2, 0, z.norte! + 0.13), 1.95); zv.mas.el.style.cssText = 'font:800 11px sans-serif;color:#fff;background:#D6342C;border-radius:8px;padding:1px 6px;'; }
      zv.mas.el.textContent = `+${resto}`; zv.mas.visible = true;
    } else if (zv.mas) zv.mas.visible = false;
  }

  function ponerNombres(zv: ZonaVis, d: SalonVivo) {
    const k = zv.z.clave;
    const nombres = (d.personal ?? []).filter((p) => p.rol === 'COCINERO' && (p.area ? claveArea(p.area) === k : k === 'COCIN')).map((p) => nombrePila(p.nombre)).filter(Boolean);
    zv.nombres.forEach(quitarEtiqueta); zv.nombres = [];
    zv.z.cocineros.slice(0, nombres.length).forEach((c, i) => {
      const e = etiqueta('sv-etq cv-cocinero', c.raiz, 1.95);
      e.el.textContent = nombres[i];
      e.el.style.cssText = 'font:700 10px sans-serif;color:#0B2C3E;background:#FBF4EC;border-radius:7px;padding:1px 6px;';
      zv.nombres.push(e);
    });
  }

  function ponerPase(d: SalonVivo) {
    const piezas = piezasPase(d);
    const clave = piezas.map((p) => p.clave).join(',');
    if (clave === clavesPase) return;
    clavesPase = clave;
    for (const h of [...paseGrupo.children]) { paseGrupo.remove(h); liberar(h); }
    const c = local.despachoCentro; if (!c) return;
    piezas.forEach((p, i) => {
      const fila = i % 3, nivel = Math.floor(i / 3);
      dibujarProducto(ctx, p.tipo, paseGrupo, c.x - 0.35 + fila * 0.3, c.y + 0.02 + nivel * 0.0, c.z - 0.3 + nivel * 0.28, 0.9);
    });
    if (piezas.length) { // campanita del pase
      malla(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('#D99E39', { metalness: 0.7, roughness: 0.2 }), c.x + 0.3, c.y + 0.03, c.z + 0.3, paseGrupo);
    }
  }

  return {
    aplicar(d) {
      const prom = d.conteos?.minutosCocinaPromedio;
      for (const zv of vis) {
        const lista = ticketsDeArea(d, zv.z.clave);
        ponerTickets(zv, lista);
        zv.activa = lista.length > 0 || zv.z.carga > 0;
        if (zv.ritmo) {
          const peor = lista[0]?.minutos ?? 0;
          zv.ritmo.visible = lista.length > 0;
          zv.ritmo.el.innerHTML = `${textoRitmo(lista.length, prom)}<div style="height:4px;margin-top:2px;border-radius:2px;background:${COLORES[colorTicket(peor)]}"></div>`;
        }
        ponerNombres(zv, d);
      }
      ponerPase(d);
    },
    paso(t, dt) {
      rojoT = t;
      const parpadeo = mover ? 0.8 + 0.2 * Math.sin(rojoT * 5) : 1;
      for (const zv of vis) {
        for (const tk of zv.tickets) { tk.mat.opacity = tk.rojo ? parpadeo : 1; if (mover) tk.malla.rotation.z = Math.sin(t * 1.3 + tk.malla.position.x) * 0.03; }
        if (zv.brillo) zv.brillo.emissiveIntensity = zv.activa ? (mover ? 0.5 + 0.2 * Math.sin(t * 3) : 0.6) : 0;
        if (!mover) continue;
        for (const o of zv.anim) o.rotation.y += dt * (zv.activa ? 14 : 0);
        zv.vapor.forEach((v, i) => {
          v.visible = zv.activa;
          if (zv.activa) { const f = (t * 0.5 + i / 3) % 1; v.position.y = 1.55 + f * 0.5; (v.material as THREE.MeshBasicMaterial).opacity = 0.35 * (1 - f); }
        });
      }
    },
    destruir() {
      for (const zv of vis) {
        for (const e of [zv.ritmo, zv.mas, ...zv.nombres]) if (e) quitarEtiqueta(e);
      }
      geoTicket.dispose();
      liberar(raiz); escena.remove(raiz);
    },
  };
}

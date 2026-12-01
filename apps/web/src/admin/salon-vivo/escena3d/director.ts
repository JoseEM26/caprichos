import * as THREE from 'three';
import { azar, formaCorazon, liberar, type Ctx, type Etq } from './base';
import { construirCapriMesera, crearBandeja, crearBolsa, crearCaja, crearLibreta, crearMoto, persona, animarGente, ponerProductosBandeja, type CapriPiezas, type Persona } from './personas';
import { COLOR_ESTADO, type Local, type MesaEsc } from './local';
import { buscarRuta, claveArea, type PlanoEscena } from './planoAEscena';
import { TEMAS, type Tema } from './temas';
import type { Sonido } from './sonido';
import { cargarMotorAvatar, construirPersonaAvatar, usaAvatarReal, type MotorAvatar } from './avatarReal';
import { cantidadClientes, opcionesClasicas, TOPE_PERSONAS, TOPE_PERSONAS_LIGERO } from './acompanantes';
import type { Foco, V2 } from './camaraDirector';
import { repartirSillas, revisarAtasco, rastroNuevo, type Rastro } from './atasco';
import { estaListo, frasePaseo, lineasListasParaLlevar, planEntrega, productosBandeja } from './entrega';
import { aplicarConsumo, dibujarProducto, echaVapor, MARCA, nivelConsumo, planServicio, ponerPiezasBandeja, tiposDeLineas } from './productos3d';
import { crearCocinaVisual } from './cocinaVisual';
import { fraseEntrega, fraseEspera, primerNombre } from './frases';
import { chipReparto, diffPersonal, elegirSlotEntrega, elegirTarea, ESPERA_TOPE, ESPERA_TOPE_LIGERO, gruposEspera, MAX_MESEROS_EXTRA, MAX_MESEROS_EXTRA_LIGERO, MAX_MOTOS, MAX_MOTOS_LIGERO, nombreRepartidor, repartirMotos } from './operacion';
import type { AvatarVivo, PedidoVivo, SalonVivo } from '../salonVivoApi';

/**
 * Director: anima la escena SOLO con lo que cambia en los datos reales.
 * Un cliente llega cuando una mesa se ocupa y se va cuando se libera; Capri lleva al salón lo que aparece en despacho;
 * los cocineros trabajan más rápido en el área con más carga. Nada se inventa: sin cambios, solo hay vida de fondo.
 */
type Punto = [number, number] | THREE.Vector3;

interface Agente { obj: any; ruta: THREE.Vector3[]; vel: number; alLlegar?: () => void; v?: number; rastro?: Rastro }

type Tarea = (
  | { tipo: 'pedido'; codigo: string; mesaId: string }
  | { tipo: 'llevar'; codigo: string }
  | { tipo: 'delivery'; codigo: string }
  | { tipo: 'cuenta'; mesaId: string }
  | { tipo: 'tomar'; mesaId: string }
  | { tipo: 'limpiar'; mesaId: string }
) & { /** Segundo de la escena en que se encoló (para atender primero a quien más espera) */ desde?: number };

interface Mesero {
  nombre: string; esCapri: boolean; idx?: number; obj: any; per?: Persona; bandeja: THREE.Group; bolsa: THREE.Group; libreta: THREE.Group;
  caja?: THREE.Group; base: THREE.Vector3; vel: number; tarea: Tarea | 'paseo' | null; globo: Etq; globoHasta: number;
  /** Etiqueta con el nombre de pila (solo los meseros extra) */
  etqNombre?: Etq;
}

interface Grupo { personas: Persona[]; fase: 'llegando' | 'sentado' | 'saliendo' }

/** Un repartidor con su moto, su caja y su chip. Salen cuando su pedido pasa a reparto y vuelven cuando deja de estarlo. */
interface Slot {
  rep: Persona; moto: THREE.Group; cajaRep: THREE.Group; parqueo: THREE.Vector3; alLado: THREE.Vector3; alLadoG: [number, number]; lejos: THREE.Vector3;
  estado: 'parqueada' | 'ruta'; /** Recibiendo la caja de Capri (no se le asigna ni se le llama de vuelta) */ ocupado: boolean; codigo: string | null; chip: Etq;
}

export interface ResumenMesero { nombre: string; esCapri: boolean; ocupado: boolean; texto: string }

const UMBRAL_DEMORA = 15;

export function crearDirector(ctx: Ctx, plano: PlanoEscena, local: Local, gente: Set<Persona>, sonido: Sonido, alCambiar: () => void) {
  const { escena, M, malla, G, etiqueta } = ctx;
  const { ancho, alto } = plano;
  let t = 0, vivo = true;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const espera = (ms: number, fn: () => void) => {
    const id = setTimeout(() => { timers.delete(id); if (vivo) fn(); }, ctx.reducir ? Math.min(ms, 50) : ms);
    timers.add(id);
  };

  /* ---------- Puntos clave ---------- */
  const ent = plano.entrada;
  const entradaG: [number, number] = ent ? [ent.cx + ancho / 2, ent.cz + alto / 2] : [ancho - 0.5, plano.pasilloY];
  const dirG: [number, number] = ent ? [ent.dirX, ent.dirZ] : [1, 0];
  const afueraG: [number, number] = [entradaG[0] + dirG[0] * 2.2, entradaG[1] + dirG[1] * 2.2];
  const aGrid = (v: THREE.Vector3): [number, number] => [v.x + ancho / 2, v.z + alto / 2];
  const enGrid = (p: Punto): THREE.Vector3 => (Array.isArray(p) ? G(p[0], p[1]) : p.clone());
  const libreEn = (x: number, y: number): [number, number] => {
    const i = Math.floor(x), j = Math.floor(y);
    return plano.bloqueo[j]?.[i] === false ? [x, y] : [x, plano.pasilloY];
  };

  /* ---------- Agentes que caminan ---------- */
  const agentes = new Set<Agente>();
  function caminar(obj: any, puntos: Punto[], vel: number, alLlegar?: () => void) {
    const ruta = puntos.map(enGrid);
    const o = obj.raiz || obj;
    if (ctx.reducir) { // sin movimiento: llega de una vez
      const f = ruta[ruta.length - 1];
      if (f) { o.position.x = f.x; o.position.z = f.z; }
      alLlegar?.();
      return null;
    }
    const ag: Agente = { obj, ruta, vel, alLlegar, rastro: rastroNuevo(t) };
    agentes.add(ag);
    return ag;
  }
  const caminando = (o: any) => { for (const a of agentes) if ((a.obj.raiz || a.obj) === o) return true; return false; };
  /** Camino real por celdas libres desde donde está el objeto hasta una celda del plano. */
  const rutaA = (obj: any, destino: [number, number], extra: Punto[] = []): Punto[] => {
    const o = obj.raiz || obj;
    return [...buscarRuta(plano, aGrid(o.position), destino), ...extra];
  };
  function moverAgentes(dt: number) {
    const lista = [...agentes];
    for (const ag of lista) {
      const o = ag.obj.raiz || ag.obj;
      const est = ag.obj.raiz ? ag.obj : ag.obj.userData;
      const destino = ag.ruta[0];
      if (!destino) { agentes.delete(ag); est.ritmo = 0; ag.alLlegar?.(); continue; }
      const dx = destino.x - o.position.x, dz = destino.z - o.position.z;
      const dist = Math.hypot(dx, dz);
      // Atascado (otra persona o un mueble le cierra el paso): a los pocos segundos queda en su destino final, nunca caminando en el sitio
      const fin = ag.ruta[ag.ruta.length - 1];
      const tramo = revisarAtasco(ag.rastro ?? rastroNuevo(t), Math.hypot(fin.x - o.position.x, fin.z - o.position.z), t);
      ag.rastro = tramo.rastro;
      if (tramo.atascado) { o.position.x = fin.x; o.position.z = fin.z; ag.ruta = []; est.ritmo = 0; continue; }
      ag.v = Math.min(ag.vel, (ag.v || 0) + ag.vel * 2.4 * dt);
      let v = ag.v;
      if (ag.ruta.length === 1 && dist < 0.7) v *= Math.max(0.3, dist / 0.7);
      const paso = v * dt;
      if (dist <= paso) { o.position.x = destino.x; o.position.z = destino.z; ag.ruta.shift(); }
      else {
        let mx = dx / dist, mz = dz / dist;
        for (const ot of lista) {
          if (ot === ag) continue;
          const q = (ot.obj.raiz || ot.obj).position;
          const ex = o.position.x - q.x, ez = o.position.z - q.z, d = Math.hypot(ex, ez);
          if (d > 0.01 && d < 0.55) { const f = (0.55 - d) / 0.55, px = -mz, pz = mx; mx += (ex / d) * f * 0.6 + px * f * 0.4; mz += (ez / d) * f * 0.6 + pz * f * 0.4; }
        }
        const n = Math.hypot(mx, mz) || 1;
        o.position.x += (mx / n) * paso; o.position.z += (mz / n) * paso;
      }
      est.paso = (est.paso || 0) + dt * v * 5.4;
      est.ritmo = v / ag.vel;
      if (dist > 0.02) {
        let d = Math.atan2(dx, dz) - o.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        o.rotation.y += d * Math.min(1, dt * 8);
      }
    }
  }

  /* ---------- Capri: la única mesera de la escena ---------- */
  const capriObj = new THREE.Group(); escena.add(capriObj);
  let capri: CapriPiezas | null = null;
  const capriEstado = { anim: 'reposo', animDesde: 0, animDur: 0, proxAccion: 4, felizHasta: 0 };
  const bandejaC = crearBandeja(ctx, capriObj, 0.66, 0.32);
  const bolsaC = crearBolsa(ctx, capriObj, 0.32, 0.38, 0.15);
  const cajaC = crearCaja(ctx, capriObj, 0, 0.66, 0.34);
  const globoC = etiqueta('sv-globo', capriObj, 1.75); globoC.visible = false;
  let globoCHasta = 0;
  const globoCaja = etiqueta('sv-globo caja', new THREE.Vector3(), 0); globoCaja.visible = false;
  let globoCajaHasta = 0;
  const base = (fx: number, dy: number) => { const [x, y] = libreEn(ancho * fx, plano.pasilloY - dy); return G(x, y); };
  const meseros: Mesero[] = [{
    nombre: 'Capri', esCapri: true, obj: capriObj, bandeja: bandejaC, bolsa: bolsaC, libreta: crearLibreta(ctx, capriObj, -0.1, 0.66, 0.34),
    caja: cajaC, base: base(0.375, 1.2), vel: 2.3, tarea: null, globo: globoC, globoHasta: 0,
  }];
  capriObj.position.copy(meseros[0].base);
  const raizDe = (ms: Mesero) => ms.obj.raiz || ms.obj;
  function ponerCapri(nuevo: Tema) {
    if (capri) { capriObj.remove(capri.raiz); liberar(capri.raiz); }
    capri = construirCapriMesera(ctx, nuevo, formaCorazon);
    capri.raiz.scale.setScalar(0.44);
    capriObj.add(capri.raiz);
  }
  function decir(txt: string, s = 3.5) { globoC.el.textContent = txt; globoC.visible = true; globoCHasta = t + s; }
  function hablar(ms: Mesero, txt: string, s = 3) {
    if (ms.esCapri) return decir(txt, s);
    ms.globo.el.textContent = txt; ms.globo.visible = true; ms.globoHasta = t + s;
  }
  function accion(nombre: string, dur: number) { capriEstado.anim = nombre; capriEstado.animDesde = t; capriEstado.animDur = dur; }
  function saludar(ms: Mesero) { if (ms.esCapri) accion('saludando', 2); else ms.per!.saludaHasta = t + 1.8; }
  function avisoCaja(txt: string) {
    if (!local.cajero) return;
    local.cajero.raiz.getWorldPosition(globoCaja.pos as THREE.Vector3); (globoCaja.pos as THREE.Vector3).y = 1.85;
    globoCaja.el.textContent = txt; globoCaja.visible = true; globoCajaHasta = t + 2.6;
  }
  function cargar(ms: Mesero, que: 'bandeja' | 'bolsa' | 'caja' | null) {
    ms.bandeja.visible = que === 'bandeja'; ms.bolsa.visible = que === 'bolsa'; if (ms.caja) ms.caja.visible = que === 'caja';
    if (ms.per) ms.per.carga = !!que;
  }
  /** Chip de texto sobre el 3D (nombres, repartidores, espera): el color lo fija el estado, sin tocar la hoja de estilos. */
  const estiloChip = (el: HTMLElement, fondo: string, color: string = MARCA.crema) =>
    Object.assign(el.style, { background: fondo, color, font: '800 10px/1.25 var(--sv-f-disp, sans-serif)', padding: '2px 8px', borderRadius: '99px', boxShadow: '0 2px 8px rgba(0,0,0,.3)' });

  /* ---------- Meseros reales: uno por mozo en turno (además de Capri) ---------- */
  /** [fracción del ancho, distancia al pasillo, velocidad] de cada base extra: cerca del despacho, distintas entre sí y de la de Capri. */
  const BASES_EXTRA: Array<[number, number, number]> = [[0.5, 1.2, 2.1], [0.25, 1.6, 2.5], [0.62, 0.9, 1.95]];
  function crearMeseroExtra(nombre: string): Mesero {
    const usados = new Set(meseros.map((m) => m.idx));
    const idx = [0, 1, 2].find((i) => !usados.has(i)) ?? 0;
    const per = persona(ctx, gente, { ropa: MARCA.crema, pantalon: MARCA.navy, mandil: MARCA.naranja, gorro: null, rol: 'mesero', lentes: false, estilo: azar(['corto', 'largo', 'cola']) });
    const [fx, dy, vel] = BASES_EXTRA[idx];
    const b = base(fx, dy);
    per.raiz.position.copy(b); escena.add(per.raiz);
    const globo = etiqueta('sv-globo', per.raiz, 2.05); globo.visible = false;
    const etqNombre = etiqueta('sv-etq-mesero', per.raiz, 1.75); etqNombre.el.textContent = nombre; estiloChip(etqNombre.el, MARCA.naranja);
    return {
      nombre, esCapri: false, obj: per, per, idx, bandeja: crearBandeja(ctx, per.raiz, 0.85, 0.34), bolsa: crearBolsa(ctx, per.raiz, 0.3, 0.7, 0.22),
      libreta: crearLibreta(ctx, per.raiz, -0.1, 0.95, 0.3), caja: crearCaja(ctx, per.raiz, 0, 0.85, 0.36), base: b, vel, tarea: null, globo, globoHasta: 0, etqNombre,
    };
  }
  function quitarMesero(ms: Mesero) {
    const per = ms.per!;
    escena.remove(per.raiz); liberar(per.raiz); gente.delete(per);
    ctx.quitarEtiqueta(ms.globo); if (ms.etqNombre) ctx.quitarEtiqueta(ms.etqNombre);
    meseros.splice(meseros.indexOf(ms), 1);
  }
  /** Agrega o quita meseros según el personal con asistencia; solo se quita a quien está libre (si no, en el siguiente refresco). */
  function sincronizarPersonal(d: SalonVivo) {
    const max = ctx.ligero ? MAX_MESEROS_EXTRA_LIGERO : MAX_MESEROS_EXTRA;
    const extras = () => meseros.filter((m) => !m.esCapri);
    const { agregar, quitar } = diffPersonal(extras().map((m) => m.nombre), d.personal, max);
    for (const n of quitar) { const ms = extras().find((m) => m.nombre === n); if (ms && !ms.tarea && !caminando(raizDe(ms))) quitarMesero(ms); }
    for (const n of agregar) if (extras().length < max) meseros.push(crearMeseroExtra(n));
  }

  /* ---------- Estado vivo de la escena ---------- */
  const grupos = new Map<string, Grupo>();
  const meseDe = new Map(local.mesas.map((m) => [m.id, m]));
  const tareas: Tarea[] = [];
  const encolar = (tk: Tarea) => { tk.desde = t; tareas.push(tk); };
  let datos: SalonVivo | null = null;
  let despachoOcupado = false;
  const clientesLlevar = new Map<string, { per: Persona; spot: number }>();
  let codigosDespacho = new Set<string>();
  let firmaCaja = '';
  const entregas = new Set<string>();

  /* ---------- Clientes con su avatar real (titular de la mesa y cliente para llevar) ---------- */
  let motorAvatar: MotorAvatar | null = null;
  let avatarFallo = false;
  let cargandoAvatar = false;
  let esperando: { d: SalonVivo; primera: boolean } | null = null;
  const avataresEnUso = () => { let n = 0; for (const p of gente) if (p.avatarReal) n++; return n; };
  const topePersonas = () => (ctx.ligero ? TOPE_PERSONAS_LIGERO : TOPE_PERSONAS);
  /**
   * El cliente usa su avatar si ya está cargado y hay cupo; si no trae avatar (o sin motor, en modo ligero o sin cupo),
   * un hombre o una mujer clásicos, elegidos de forma estable por la semilla (id del pedido y puesto).
   */
  const firmas = new WeakMap<Persona, string>();
  const firmaDe = (a: AvatarVivo | null | undefined) => (a?.config ? JSON.stringify(a.config) : '');
  function crearCliente(avatar: AvatarVivo | null | undefined, sem: string): Persona {
    const per = construirCliente(avatar, sem);
    firmas.set(per, firmaDe(avatar));
    return per;
  }
  /**
   * Si el cliente cambió su avatar en la carta, el muñeco se reconstruye en el mismo lugar y postura (al siguiente refresco de datos).
   * Devuelve el muñeco nuevo, o el mismo si no cambió, si camina (se reintenta en el siguiente refresco) o si su avatar aún no se bajó.
   */
  function refrescarAvatar(per: Persona, avatar: AvatarVivo | null | undefined, sem: string): Persona {
    const firma = firmaDe(avatar);
    if (firmas.get(per) === firma || caminando(per.raiz) || (firma && !motorAvatar)) return per;
    const nuevo = crearCliente(avatar, sem);
    nuevo.raiz.position.copy(per.raiz.position); nuevo.raiz.rotation.y = per.raiz.rotation.y;
    nuevo.sentado = per.sentado; nuevo.mesaId = per.mesaId;
    if (per.sentado) {
      nuevo.ritmo = 0; nuevo.cuerpo.position.y = -0.05;
      nuevo.piernas.forEach((pi) => { pi.rotation.x = -1.5; }); nuevo.rodillas.forEach((r) => { r.rotation.x = 1.5; });
    }
    escena.add(nuevo.raiz);
    retirar(per);
    return nuevo;
  }
  function construirCliente(avatar: AvatarVivo | null | undefined, sem: string): Persona {
    if (motorAvatar && !ctx.ligero) {
      const propio = usaAvatarReal(avatar, ctx.ligero, avataresEnUso());
      if (propio) {
        const real = construirPersonaAvatar(ctx, gente, motorAvatar, avatar!.config);
        if (real) return real;
      }
    }
    // Sin avatar propio: hombre o mujer clásico, estable por semilla
    return persona(ctx, gente, opcionesClasicas(sem));
  }
  const hayAvatares = (d: SalonVivo) => d.mesas.some((m) => m.pedido?.avatar?.config) || [...d.caja, ...d.cocina, ...d.despacho].some((p) => p.modalidad === 'LLEVAR' && p.avatar?.config);

  const mesaPorId = (id: string) => meseDe.get(id);
  /** Mesas a las que Capri ya les llevó el pedido (id de mesa → id del pedido): aunque el sistema aún no lo marque entregado, el cliente ya come. */
  const servidasPorCapri = new Map<string, string>();
  const estadoDe = (m: MesaEsc) => {
    const d = datos?.mesas.find((x) => x.id === m.id);
    const real = d?.estado ?? 'LIBRE';
    return real === 'ESPERANDO' && d?.pedido && servidasPorCapri.get(m.id) === (d.pedido.id ?? d.pedido.codigo) ? 'COMIENDO' : real;
  };

  function sentar(per: Persona, silla: MesaEsc['sillas'][number], m: MesaEsc) {
    per.sentado = true; per.mesaId = m.id; per.ritmo = 0; per.cuerpo.position.y = -0.05;
    per.piernas.forEach((pi) => { pi.rotation.x = -1.5; }); per.rodillas.forEach((r) => { r.rotation.x = 1.5; });
    per.raiz.position.set(silla.mundo.x, 0, silla.mundo.z);
    per.raiz.rotation.y = Math.atan2(m.cx - silla.mundo.x, m.cz - silla.mundo.z);
  }
  function pararse(per: Persona) {
    per.sentado = false; per.mesaId = undefined; per.manoArriba = false; per.tel.visible = false; per.cuerpo.position.y = 0;
    per.piernas.forEach((pi) => { pi.rotation.x = 0; }); per.rodillas.forEach((r) => { r.rotation.x = 0; });
  }
  /** Nombre de pila sobre el titular de la mesa y el cliente de para llevar. */
  const nombresCli = new Map<Persona, Etq>();
  function ponerNombre(per: Persona, txt: string | null) {
    const e = nombresCli.get(per);
    if (!txt) { if (e) { ctx.quitarEtiqueta(e); nombresCli.delete(per); } return; }
    if (e) { if (e.el.textContent !== txt) e.el.textContent = txt; return; }
    const n = etiqueta('sv-etq-nombre', per.raiz, 1.65); n.el.textContent = txt;
    estiloChip(n.el, 'rgba(251,244,236,.92)', MARCA.navy); n.el.style.fontSize = '10px'; nombresCli.set(per, n);
  }
  const clienteDePedido = (codigo?: string) => (datos && codigo ? primerNombre([...datos.caja, ...datos.cocina, ...datos.despacho].find((p) => p.codigo === codigo)?.cliente) : null);
  /** La cuenta (una hoja con una franja naranja) sobre la mesa que pide pagar. */
  const cuentas = new Map<string, THREE.Group>();
  function ponerCuenta(m: MesaEsc, si: boolean) {
    const c = cuentas.get(m.id);
    if (!si) { if (c) { escena.remove(c); liberar(c); cuentas.delete(m.id); } return; }
    if (c) return;
    const g = new THREE.Group(); g.position.set(m.cx, 0.77, m.cz + 0.1); g.rotation.y = 0.4; escena.add(g);
    malla(new THREE.BoxGeometry(0.16, 0.012, 0.11), M('#FFFFFF'), 0, 0, 0, g);
    malla(new THREE.BoxGeometry(0.16, 0.014, 0.025), M(MARCA.naranja), 0, 0.001, 0.04, g);
    cuentas.set(m.id, g);
  }
  const retirar = (per: Persona) => { ponerNombre(per, null); escena.remove(per.raiz); liberar(per.raiz); gente.delete(per); };

  function personasDeMesa(m: MesaEsc) {
    const d = datos?.mesas.find((x) => x.id === m.id);
    return cantidadClientes({ personas: d?.pedido?.personas, bebidas: d?.pedido?.bebidas, sillas: m.sillas.length, cupo: Math.max(1, topePersonas() - gente.size) });
  }

  function llegarMesa(m: MesaEsc, inmediato: boolean) {
    // Solo sillas libres de esta mesa: nunca más personas que sillas
    const asignadas = repartirSillas(personasDeMesa(m), m.sillas.length).sillas;
    const n = asignadas.length;
    const pedidoMesa = datos?.mesas.find((x) => x.id === m.id)?.pedido;
    const grupo: Grupo = { personas: [], fase: 'llegando' };
    grupos.set(m.id, grupo);
    let llegaron = 0;
    for (let i = 0; i < n; i++) {
      const per = crearCliente(i === 0 ? pedidoMesa?.avatar : null, `${pedidoMesa?.id ?? pedidoMesa?.codigo ?? m.id}:${i}`);
      grupo.personas.push(per);
      escena.add(per.raiz);
      const silla = m.sillas[asignadas[i]];
      const listo = () => {
        sentar(per, silla, m);
        if (++llegaron === n) grupo.fase = 'sentado';
        sincronizarMesa(m); // el conteo de la mesa sigue a las personas realmente sentadas
      };
      if (inmediato) { listo(); continue; }
      per.raiz.position.copy(G(afueraG[0] + i * 0.5 * dirG[1], afueraG[1] + i * 0.5 * dirG[0]));
      espera(i * 450, () => caminar(per, [entradaG, ...rutaDesdeEntrada(silla.grilla)], 1.6, listo));
    }
    if (!inmediato) {
      const libre = meseros.find((ms) => !ms.tarea && !caminando(raizDe(ms)));
      if (libre) { hablar(libre, `¡Bienvenidos! Pasen a la ${m.nombre} 😊`, 2.6); saludar(libre); }
      encolar({ tipo: 'tomar', mesaId: m.id });
    }
  }
  const rutaDesdeEntrada = (dest: [number, number]): Punto[] => buscarRuta(plano, entradaG, dest);

  function irseMesa(m: MesaEsc, pasaPorCaja: boolean) {
    const g = grupos.get(m.id);
    if (!g) return;
    g.fase = 'saliendo';
    grupos.delete(m.id);
    m.comida.clear(); m.vapor = []; servidaT.delete(m.id); nivelDibujado.delete(m.id);
    let fueron = 0;
    const salio = () => { if (++fueron === g.personas.length) { sincronizarMesa(m); encolar({ tipo: 'limpiar', mesaId: m.id }); alCambiar(); } };
    g.personas.forEach((per, i) => {
      pararse(per);
      const silla = m.sillas[i] ?? m.sillas[0];
      const salida = (desde: [number, number]): Punto[] => [...buscarRuta(plano, desde, entradaG), afueraG];
      const fin = () => { retirar(per); salio(); };
      if (i === 0 && pasaPorCaja) {
        espera(200, () => caminar(per, [...buscarRuta(plano, silla.grilla, local.pagoPunto)], 1.5, () => {
          per.raiz.rotation.y = Math.PI;
          avisoCaja(`${m.nombre} pagó ✓`); if (local.cajero) local.cajero.trabajando = t + 1.6; sonido.caja();
          espera(1500, () => caminar(per, salida(local.pagoPunto), 1.6, fin));
        }));
      } else {
        espera(600 + i * 350, () => caminar(per, salida(silla.grilla), 1.6, fin));
      }
    });
  }

  /** Segundo de la escena en que se sirvió cada mesa y último nivel de consumo dibujado (vasos y platos bajan mientras comen). */
  const servidaT = new Map<string, number>();
  const nivelDibujado = new Map<string, number>();
  function servirMesa(m: MesaEsc) {
    m.comida.clear(); m.vapor = [];
    servidaT.set(m.id, t); nivelDibujado.delete(m.id);
    const g = grupos.get(m.id);
    const n = g ? g.personas.length : personasDeMesa(m);
    const ped = datos?.mesas.find((x) => x.id === m.id)?.pedido;
    const { vasos, platos } = productosBandeja(ped?.bebidas, ped?.productos);
    const hayDatos = !!ped && ((ped.bebidas ?? 0) > 0 || (ped.productos ?? 0) > 0);
    const plan = ped?.lineas?.length ? planServicio(ped.lineas, n) : null;
    m.sillas.slice(0, n).forEach((s, i) => {
      const pos = s.local.clone().multiplyScalar(0.45);
      if (plan) {
        // Cada cliente recibe lo suyo: su bebida y su plato (un poco hacia cada lado de la silla)
        const r = plan[i] ?? { bebida: null, plato: null };
        const lado = new THREE.Vector3(-pos.z, 0, pos.x).normalize().multiplyScalar(0.09);
        if (r.plato) dibujarProducto(ctx, r.plato, m.comida, pos.x - lado.x, 0.755, pos.z - lado.z);
        if (r.bebida) {
          const alto = dibujarProducto(ctx, r.bebida, m.comida, pos.x + lado.x, 0.755, pos.z + lado.z);
          if (echaVapor(r.bebida)) m.vapor.push(new THREE.Vector3(m.cx + pos.x + lado.x, alto + 0.04, m.cz + pos.z + lado.z));
        }
        return;
      }
      malla(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16), M('#FFFFFF'), pos.x, 0.76, pos.z, m.comida);
      // Sin líneas (datos viejos): un vaso por bebida y comida en los platos que corresponden; sin datos, lo de siempre
      const tipo = hayDatos ? (i < vasos ? 0 : i < vasos + platos ? 1 + ((i + Number(m.id)) % 2) : -1) : (i + Number(m.id)) % 3;
      if (tipo === -1) return;
      if (tipo === 0) { malla(new THREE.CylinderGeometry(0.06, 0.05, 0.17, 12), M('#E67929'), pos.x, 0.86, pos.z, m.comida); m.vapor.push(new THREE.Vector3(m.cx + pos.x, 0.96, m.cz + pos.z)); }
      else if (tipo === 1) malla(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 14), M('#5B3A29'), pos.x, 0.81, pos.z, m.comida);
      else malla(new THREE.BoxGeometry(0.16, 0.06, 0.1), M('#C9874A'), pos.x, 0.8, pos.z, m.comida);
    });
  }

  /** Pone la mesa como dicen los datos (anillo, etiqueta, platos, mano arriba). */
  function sincronizarMesa(m: MesaEsc) {
    const d = datos?.mesas.find((x) => x.id === m.id);
    const est = estadoDe(m);
    if (est === 'LIBRE' || est === 'RESERVADA') { servidasPorCapri.delete(m.id); servidaT.delete(m.id); nivelDibujado.delete(m.id); }
    (m.anillo.material as THREE.MeshBasicMaterial).color.setHex(COLOR_ESTADO[est]);
    m.cartel.visible = est === 'RESERVADA';
    const g = grupos.get(m.id);
    if (g) g.personas.forEach((p, i) => { p.manoArriba = est === 'POR_COBRAR' && i === 0; });
    ponerCuenta(m, est === 'POR_COBRAR' && !!g);
    if (g?.personas[0]) ponerNombre(g.personas[0], ctx.ligero ? null : clienteDePedido(d?.pedido?.codigo));
    if (est === 'COMIENDO' || est === 'POR_COBRAR') { if (!m.comida.children.length && g) servirMesa(m); }
    else if (est === 'LIBRE' || est === 'RESERVADA') { m.comida.clear(); m.vapor = []; }
    const pers = g ? g.personas.filter((p) => p.sentado).length : 0;
    m.etq.el.className = `sv-etq sv-etq-mesa ${est.toLowerCase()}`;
    m.etq.el.innerHTML = `<b>${m.item.numero ?? m.nombre}</b>${g ? `${pers}/${m.seats} pers.${d?.pedido ? ' · ' + d.pedido.codigo : ''}` : `${m.seats} pers.`}<br><span class="ch">${textoMesa(est, d)}</span>`;
  }
  const textoMesa = (est: string, d?: SalonVivo['mesas'][number]) =>
    est === 'RESERVADA' ? `Reservada ${d?.reserva?.hora ?? ''}` : est === 'LIBRE' ? 'Libre' : est === 'POR_COBRAR' ? 'Pide la cuenta' : est === 'COMIENDO' ? 'Comiendo' : 'Esperando pedido';

  /* ---------- Tareas de los meseros ---------- */
  const puntoMesa = (m: MesaEsc): [number, number] => libreEn(m.servicio[0], m.servicio[1]);
  function irAMesa(ms: Mesero, m: MesaEsc, alLlegar: () => void) {
    caminar(ms.obj, rutaA(ms.obj, puntoMesa(m)), ms.vel, () => { raizDe(ms).rotation.y = m.mira; alLlegar(); });
  }
  function volverBase(ms: Mesero) {
    caminar(ms.obj, rutaA(ms.obj, aGrid(ms.base)), ms.vel * 0.9, () => { ms.tarea = null; raizDe(ms).rotation.y = 0; alCambiar(); });
  }
  /** Espera de una tarea: minutos del pedido en despacho; para las demás, minutos desde que se encoló. */
  const esperaDe = (tk: Tarea) => (tk.tipo === 'pedido' || tk.tipo === 'llevar' || tk.tipo === 'delivery' ? pedidoListo(tk.codigo)?.minutos ?? 0 : (t - (tk.desde ?? t)) / 60);
  function procesarMeseros() {
    for (const ms of [...meseros]) {
      if (ms.tarea || caminando(raizDe(ms))) continue;
      // Cola inteligente: lo que más espera primero (despacho, luego cuentas, tomar pedido y limpiar)
      const cand = tareas.map((tk, k) => ({ tk, k })).filter(({ tk }) => (tk.tipo === 'pedido' || tk.tipo === 'llevar' || tk.tipo === 'delivery' ? !despachoOcupado : true));
      const j = elegirTarea(cand.map(({ tk }) => ({ tipo: tk.tipo, espera: esperaDe(tk) })));
      if (j >= 0) {
        const tk = tareas.splice(cand[j].k, 1)[0];
        ms.tarea = tk; alCambiar();
        if (tk.tipo === 'pedido') atender(ms, tk);
        else if (tk.tipo === 'llevar') atenderLlevar(ms, tk);
        else if (tk.tipo === 'delivery') atenderDelivery(ms, tk);
        else if (tk.tipo === 'cuenta') llevarCuenta(ms, tk.mesaId);
        else if (tk.tipo === 'tomar') tomarPedido(ms, tk.mesaId);
        else limpiarMesa(ms, tk.mesaId);
        continue;
      }
      if (ms.esCapri) paseoCapri();
    }
  }
  function tomarPedido(ms: Mesero, mesaId: string) {
    const m = mesaPorId(mesaId);
    if (!m || !grupos.has(mesaId) || estadoDe(m) !== 'ESPERANDO') { ms.tarea = null; return; }
    irAMesa(ms, m, () => {
      ms.libreta.visible = true;
      if (ms.esCapri) accion('anotando', 2.9); else ms.per!.anotaHasta = t + 2.9;
      hablar(ms, azar(['¿Qué les sirvo hoy? 📝', '¡Hola! ¿Ya saben qué van a pedir?', 'Les recomiendo el frappé de caramelo 😉']), 2.4);
      espera(2900, () => { ms.libreta.visible = false; volverBase(ms); });
    });
  }
  function llevarCuenta(ms: Mesero, mesaId: string) {
    const m = mesaPorId(mesaId);
    if (!m || !grupos.has(mesaId)) { ms.tarea = null; return; }
    irAMesa(ms, m, () => {
      hablar(ms, 'Aquí tiene su cuenta 🧾', 2.4);
      espera(1800, () => volverBase(ms));
    });
  }
  function limpiarMesa(ms: Mesero, mesaId: string) {
    const m = mesaPorId(mesaId);
    if (!m || grupos.has(mesaId)) { ms.tarea = null; return; }
    irAMesa(ms, m, () => {
      if (ms.per) ms.per.limpiaHasta = t + 2.6; else accion('baile', 2.4);
      hablar(ms, '¡Mesa lista! ✨', 2.2);
      espera(2600, () => { m.comida.clear(); m.vapor = []; volverBase(ms); });
    });
  }
  const pedidoListo = (codigo: string): PedidoVivo | undefined => datos?.despacho.find((p) => p.codigo === codigo) ?? datos?.cocina.find((p) => p.codigo === codigo && estaListo(p));
  const pedidoDeMesaListo = (mesaId: string) => !!datos && [...datos.despacho, ...datos.cocina].some((p) => p.modalidad === 'MESA' && p.mesaIds.includes(mesaId) && estaListo(p));
  function atender(ms: Mesero, tk: Extract<Tarea, { tipo: 'pedido' }>) {
    const m = mesaPorId(tk.mesaId);
    if (!m || !pedidoListo(tk.codigo) || !local.despachoPunto) { ms.tarea = null; return; }
    despachoOcupado = true;
    const o = raizDe(ms);
    caminar(ms.obj, rutaA(ms.obj, local.despachoPunto), ms.vel, () => {
      o.rotation.y = Math.PI;
      espera(650, () => {
        despachoOcupado = false;
        const pl = pedidoListo(tk.codigo);
        // Entrega parcial: lo que ya está listo va primero; si no hay detalle de listas, todo el pedido
        const llevar = pl?.lineas?.length ? (lineasListasParaLlevar(pl.lineas).length ? lineasListasParaLlevar(pl.lineas) : pl.lineas) : null;
        if (llevar) ponerPiezasBandeja(ctx, ms.bandeja, tiposDeLineas(llevar));
        else { const { vasos, platos } = productosBandeja(pl?.bebidas, pl?.productos); ponerProductosBandeja(ctx, ms.bandeja, vasos, platos); }
        cargar(ms, 'bandeja'); ocultarBandeja(true);
        caminar(ms.obj, rutaA(ms.obj, puntoMesa(m)), ms.vel, () => {
          o.rotation.y = m.mira;
          cargar(ms, null);
          if (grupos.has(m.id)) { servirMesa(m); const pm = datos?.mesas.find((x) => x.id === m.id)?.pedido; const idPed = pm ? pm.id ?? pm.codigo : null; if (idPed) servidasPorCapri.set(m.id, idPed); sincronizarMesa(m); }
          if (ms.esCapri) capriEstado.felizHasta = t + 3.5;
          saludar(ms); hablar(ms, fraseEntrega(pl?.cliente, llevar ?? pl?.lineas));
          espera(1500, () => volverBase(ms));
        });
      });
    });
  }
  function atenderLlevar(ms: Mesero, tk: Extract<Tarea, { tipo: 'llevar' }>) {
    const c = clientesLlevar.get(tk.codigo);
    if (!c || !local.despachoPunto) { ms.tarea = null; return; }
    despachoOcupado = true;
    const o = raizDe(ms);
    caminar(ms.obj, rutaA(ms.obj, local.despachoPunto), ms.vel, () => {
      o.rotation.y = Math.PI;
      espera(650, () => {
        despachoOcupado = false;
        cargar(ms, 'bolsa'); ocultarBandeja(true);
        const spot = local.esperaLlevar[c.spot];
        caminar(ms.obj, rutaA(ms.obj, [spot[0], spot[1] - 0.8]), ms.vel, () => {
          o.rotation.y = 0;
          cargar(ms, null);
          if (ms.esCapri) capriEstado.felizHasta = t + 3.5;
          const pl = pedidoListo(tk.codigo); saludar(ms); hablar(ms, fraseEntrega(pl?.cliente, pl?.lineas));
          c.per.saludaHasta = t + 1.5; c.per.usaCel = false;
          espera(1200, () => volverBase(ms));
        });
      });
    });
  }
  /** Delivery: cocina → caja de cartón → entrada → se la da al primer repartidor libre, que se va en su moto → Capri vuelve. */
  function atenderDelivery(ms: Mesero, tk: Extract<Tarea, { tipo: 'delivery' }>) {
    if (!local.despachoPunto) { ms.tarea = null; return; }
    const sel = elegirSlotEntrega(slots.map((x) => ({ estado: x.estado, ocupado: ocupadoSlot(x), codigo: x.codigo })), maxMotos);
    const s = sel === 'nuevo' ? crearSlot() : slots[sel.k];
    despachoOcupado = true; s.ocupado = true; s.codigo = tk.codigo;
    const o = raizDe(ms);
    const adentro = libreEn(entradaG[0] - dirG[0] * 1.3, entradaG[1] - dirG[1] * 1.3);
    const miraAfuera = Math.atan2(dirG[0], dirG[1]);
    const afueraRep = G(entradaG[0] + dirG[0] * 0.9, entradaG[1] + dirG[1] * 0.9);
    // El repartidor tiene que estar afuera con su moto: si salió a una entrega, vuelve primero
    let intentos = 0;
    const repartidorListo = (cb: () => void) => {
      if (s.estado === 'ruta' && !caminando(s.moto)) volverMoto(s);
      if ((s.estado === 'parqueada' && !caminando(s.moto)) || ++intentos > 40) {
        // Último recurso: si la moto no volvió, baja al repartidor ya (nunca camina estando montado)
        if (s.estado === 'ruta') { quitarAgentes(s.moto); s.estado = 'parqueada'; s.moto.visible = true; s.moto.position.copy(s.parqueo); bajarRepartidor(s); }
        cb();
      } else espera(500, () => repartidorListo(cb));
    };
    caminar(ms.obj, rutaA(ms.obj, local.despachoPunto), ms.vel, () => {
      o.rotation.y = Math.PI;
      espera(650, () => {
        despachoOcupado = false;
        cargar(ms, 'caja'); ocultarBandeja(true);
        caminar(ms.obj, rutaA(ms.obj, adentro), ms.vel, () => {
          o.rotation.y = miraAfuera;
          repartidorListo(() => {
            caminar(s.rep, [afueraRep], 1.8, () => {
              s.rep.raiz.rotation.y = miraAfuera + Math.PI;
              hablar(ms, azar(['¡Aquí está el pedido! Buen viaje 🛵', 'Delivery listo, ¡cuidado en el camino! 💛']));
              saludar(ms); cargar(ms, null); s.cajaRep.visible = true;
              espera(1300, () => {
                caminar(s.rep, [s.alLadoG], 2, () => {
                  s.cajaRep.visible = false;
                  if (s.estado === 'parqueada') salirEnMoto(s, false);
                });
                volverBase(ms);
              });
            });
          });
        });
      });
    });
  }
  function paseoCapri() {
    const ms = meseros[0];
    if (t <= capriEstado.proxAccion) return;
    capriEstado.proxAccion = t + 7 + Math.random() * 5;
    const r = Math.random();
    if (demorado() && r < 0.5) { decir(azar(['¡Ya casi sale, gracias por esperar! 🙏', 'Voy a apurar a cocina 😅'])); return; }
    if (r < 0.3) { accion('saludando', 2.6); decir(azar(['¡Bienvenidos a Caprichos! 😊', '¿Ya probaron el frappé de caramelo?', 'Busca tu código en la pantalla 👀'])); return; }
    if (r < 0.45) { accion('baile', 3); return; }
    // No visita mesas cuyo pedido ya está listo: ahí va a entregar
    const ocupadas = local.mesas.filter((x) => grupos.has(x.id) && grupos.get(x.id)!.fase === 'sentado' && !pedidoDeMesaListo(x.id));
    const m = ocupadas.length ? azar(ocupadas) : null;
    if (!m) return;
    ms.tarea = 'paseo'; alCambiar();
    irAMesa(ms, m, () => {
      accion('saludando', 2);
      const enCocina = !!datos?.cocina.some((p) => p.mesaIds.includes(m.id) && !estaListo(p));
      const minutos = datos?.cocina.find((p) => p.mesaIds.includes(m.id))?.minutos ?? 0;
      const f = frasePaseo({ listo: pedidoDeMesaListo(m.id), enCocina, minutos, comiendo: estadoDe(m) === 'COMIENDO' });
      // Lo que de verdad pidieron esa mesa (si hay detalle): «Su waffle ya casi sale»
      const lo = fraseEspera(datos?.cocina.find((p) => p.mesaIds.includes(m.id) && !estaListo(p))?.lineas);
      if (f === 'comiendo') decir(azar(['¿Todo bien por aquí? 😊', '¡Que lo disfruten!', '¿Algo más para la mesa?']));
      else if (f === 'espera') decir(lo ? `Gracias por esperar 💛 ${lo}` : azar(['Gracias por esperar 💛 ya casi sale', 'Perdón la demora 🙏 ya casi está']));
      else if (f === 'cocina') decir(lo ?? azar(['Su pedido ya está en cocina 👩‍🍳', 'Lo estamos preparando con cariño 💛']));
      else if (f === 'listo') decir('¡Su pedido ya está listo! 🔔');
      espera(2200, () => volverBase(ms));
    });
  }
  // Solo cuenta lo que de verdad sigue en cocina: un pedido ya listo no se «demora», se entrega
  const demorado = () => !!datos && datos.cocina.some((p) => !estaListo(p) && p.minutos >= UMBRAL_DEMORA);

  function ocultarBandeja(tomando = false) {
    const listos = (datos?.despacho ?? []);
    const nMesa = Math.max(0, listos.filter((p) => p.modalidad === 'MESA').length - (tomando ? 1 : 0));
    const nOtros = listos.filter((p) => p.modalidad !== 'MESA').length;
    local.bandejas.forEach((b, i) => { b.visible = i < nMesa; });
    local.bolsas.forEach((b, i) => { b.visible = i < nOtros; });
  }

  /* ---------- Repartidores y motos: una por pedido en reparto (máx. 3; 1 en modo ligero) ---------- */
  const maxMotos = ctx.ligero ? MAX_MOTOS_LIGERO : MAX_MOTOS;
  const slots: Slot[] = [];
  const quitarAgentes = (o: unknown) => { for (const a of [...agentes]) if (a.obj === o) agentes.delete(a); };
  /** Entregando, o con su moto o él en movimiento: no se le asigna ni se le llama de vuelta. */
  const ocupadoSlot = (x: Slot) => x.ocupado || caminando(x.moto) || caminando(x.rep.raiz);
  function crearSlot(): Slot {
    const o = 1.5 * slots.length; // cada moto, un poco más lejos a lo largo de la pared
    const rep = persona(ctx, gente, { ropa: '#E67929', pantalon: '#1C1C22', gorro: 'casco', rol: 'repartidor', lentes: false, estilo: 'corto' });
    const moto = crearMoto(ctx);
    const parqueo = G(entradaG[0] + dirG[0] * 1.9 + dirG[1] * (3.2 + o), entradaG[1] + dirG[1] * 1.9 + dirG[0] * (3.2 + o));
    const alLado = G(entradaG[0] + dirG[0] * 1.4 + dirG[1] * (2.8 + o), entradaG[1] + dirG[1] * 1.4 + dirG[0] * (2.8 + o));
    const alLadoG: [number, number] = [entradaG[0] + dirG[0] * 1.4 + dirG[1] * (2.8 + o), entradaG[1] + dirG[1] * 1.4 + dirG[0] * (2.8 + o)];
    const lejos = G(parqueo.x + ancho / 2 + dirG[0] * 14, parqueo.z + alto / 2 + dirG[1] * 14);
    moto.position.copy(parqueo); moto.rotation.y = dirG[0] ? 0 : Math.PI / 2; escena.add(moto);
    rep.raiz.position.copy(alLado); rep.raiz.rotation.y = Math.atan2(-dirG[0], -dirG[1]) || 0; rep.usaCel = true;
    escena.add(rep.raiz);
    crearBolsa(ctx, rep.raiz, 0.3, 0.42, 0.12);
    const cajaRep = crearCaja(ctx, rep.raiz, 0, 0.7, 0.3);
    const chip = etiqueta('sv-etq-rep', parqueo, 1.5); chip.visible = false; estiloChip(chip.el, MARCA.navy);
    const x: Slot = { rep, moto, cajaRep, parqueo, alLado, alLadoG, lejos, estado: 'parqueada', ocupado: false, codigo: null, chip };
    slots.push(x);
    return x;
  }
  crearSlot();

  /** Repartidor en el piso junto a la moto parqueada: lo único que cambia al bajarse (la moto y él van siempre en un mismo grupo mientras está montado). */
  function bajarRepartidor(x: Slot) {
    x.moto.remove(x.rep.raiz); escena.add(x.rep.raiz);
    x.rep.enMoto = false; x.rep.cuerpo.rotation.x = 0;
    x.rep.raiz.position.copy(x.alLado); x.rep.raiz.rotation.y = Math.atan2(-dirG[0], -dirG[1]) || 0; x.rep.usaCel = true;
  }
  function salirEnMoto(x: Slot, inmediato: boolean) {
    // Causa del bug: si aquí él seguía caminando (agente propio), ese agente movía su posición LOCAL de la moto y se separaba de ella
    quitarAgentes(x.rep);
    x.ocupado = false;
    x.estado = 'ruta';
    x.rep.usaCel = false;
    x.moto.add(x.rep.raiz); x.rep.raiz.position.set(0, 0.16, -0.1); x.rep.raiz.rotation.set(0, 0, 0); x.rep.enMoto = true;
    if (datos) actualizarChips(datos);
    if (inmediato || ctx.reducir) { x.moto.visible = false; return; }
    sonido.moto();
    caminar(x.moto, [x.lejos], 4.5, () => { x.moto.visible = false; });
  }
  function volverMoto(x: Slot) {
    // Una sola moto por repartidor: si aún se alejaba, se corta ese viaje antes de traerla de vuelta
    quitarAgentes(x.moto);
    x.estado = 'parqueada';
    x.moto.visible = true;
    const fin = () => { bajarRepartidor(x); alCambiar(); };
    if (ctx.reducir) { x.moto.position.copy(x.parqueo); fin(); return; }
    x.moto.position.copy(x.lejos); sonido.moto();
    caminar(x.moto, [x.parqueo], 4.5, fin);
  }
  /** Chip de cada repartidor en ruta: nombre, código y minutos en ruta / ETA (rojo si pasa la ETA). */
  function actualizarChips(d: SalonVivo) {
    slots.forEach((x, k) => {
      const ver = x.codigo !== null && x.estado === 'ruta';
      x.chip.visible = ver;
      if (!ver) return;
      const p = d.enReparto.find((e) => e.codigo === x.codigo);
      const c = chipReparto({ nombre: nombreRepartidor(p, d.personal, k), codigo: x.codigo!, minutosEnRuta: p?.minutosEnRuta, etaMin: p?.etaMin });
      x.chip.el.textContent = c.texto; x.chip.el.dataset.estado = c.estado;
      x.chip.el.style.background = c.estado === 'tarde' ? '#B22234' : MARCA.navy;
    });
  }
  /** Una moto por pedido en reparto: salen al pasar a reparto y vuelven cuando el pedido deja de estarlo. */
  function repartirEnMotos(d: SalonVivo, primera: boolean) {
    const enRuta = d.enReparto.map((p) => p.codigo);
    const vigentes = new Set([...enRuta, ...d.despacho.filter((p) => p.modalidad === 'DELIVERY').map((p) => p.codigo)]);
    const vista = Array.from({ length: maxMotos }, (_, k) => (slots[k] ? { codigo: slots[k].codigo, ocupado: ocupadoSlot(slots[k]) } : { codigo: null, ocupado: false }));
    const { asignar, liberar: sueltos } = repartirMotos(vista, enRuta, vigentes);
    for (const k of sueltos) { const x = slots[k]; x.codigo = null; if (x.estado === 'ruta') volverMoto(x); }
    for (const [k, cod] of asignar) {
      while (slots.length <= k) crearSlot();
      const x = slots[k]; x.codigo = cod;
      if (x.estado === 'parqueada') salirEnMoto(x, primera);
    }
    actualizarChips(d);
  }

  /* ---------- Lista de espera: grupos de pie junto a la entrada ---------- */
  const esperaVis = new Map<string, { pers: Persona[]; etq: Etq }>();
  function aplicarEspera(d: SalonVivo, primera: boolean) {
    const vista = gruposEspera(d.espera, ctx.ligero ? ESPERA_TOPE_LIGERO : ESPERA_TOPE);
    const claves = new Set(vista.map((v) => v.clave));
    for (const [c, g] of [...esperaVis]) {
      if (claves.has(c)) continue;
      esperaVis.delete(c); ctx.quitarEtiqueta(g.etq);
      // Ya les dieron mesa: entran por la puerta y desaparecen (el grupo sentado llega aparte)
      for (const per of g.pers) caminar(per, [entradaG], 1.6, () => retirar(per));
    }
    vista.forEach((v, gi) => {
      const ex = esperaVis.get(v.clave);
      if (ex) { ex.etq.el.textContent = v.texto; return; }
      const lado = gi % 2 ? -1 : 1, base0 = 0.9 + Math.floor(gi / 2) * 1.1;
      const pers: Persona[] = [];
      for (let i = 0; i < v.mostrar; i++) {
        const per = persona(ctx, gente, opcionesClasicas(`espera:${v.clave}:${i}`));
        const lat = lado * (base0 + i * 0.4);
        const sp = libreEn(entradaG[0] - dirG[0] * 1.2 + dirG[1] * lat, entradaG[1] - dirG[1] * 1.2 + dirG[0] * lat);
        const mira = Math.atan2(-dirG[0], -dirG[1]) || 0;
        escena.add(per.raiz); pers.push(per);
        if (primera) { per.raiz.position.copy(G(sp[0], sp[1])); per.raiz.rotation.y = mira; }
        else { per.raiz.position.copy(G(afueraG[0], afueraG[1])); caminar(per, [entradaG, ...rutaDesdeEntrada(sp)], 1.6, () => { per.raiz.rotation.y = mira; }); }
      }
      const etq = etiqueta('sv-etq-espera', pers[0].raiz, 1.9); etq.el.textContent = v.texto; estiloChip(etq.el, MARCA.naranja);
      esperaVis.set(v.clave, { pers, etq });
    });
  }

  /* ---------- Para llevar ---------- */
  function aplicarLlevar(d: SalonVivo, primera: boolean) {
    const vivosLlevar = [...d.caja, ...d.cocina, ...d.despacho].filter((p) => p.modalidad === 'LLEVAR');
    const codigos: string[] = [];
    for (const p of vivosLlevar) if (!codigos.includes(p.codigo)) codigos.push(p.codigo);
    for (const [cod, c] of [...clientesLlevar]) {
      if (codigos.includes(cod)) continue;
      clientesLlevar.delete(cod);
      caminar(c.per, [...buscarRuta(plano, aGrid(c.per.raiz.position), entradaG), afueraG], 1.6, () => retirar(c.per));
    }
    for (const cod of codigos.slice(0, 3)) {
      const previo = clientesLlevar.get(cod);
      if (previo) {
        const pl = vivosLlevar.find((x) => x.codigo === cod);
        previo.per = refrescarAvatar(previo.per, pl?.avatar, `${pl?.id ?? cod}:0`);
        ponerNombre(previo.per, ctx.ligero ? null : primerNombre(pl?.cliente));
        continue;
      }
      const usados = new Set([...clientesLlevar.values()].map((c) => c.spot));
      const spot = [0, 1, 2].find((i) => !usados.has(i));
      if (spot === undefined) break;
      const pl = vivosLlevar.find((x) => x.codigo === cod);
      const per = crearCliente(pl?.avatar, `${pl?.id ?? cod}:0`);
      escena.add(per.raiz);
      clientesLlevar.set(cod, { per, spot });
      ponerNombre(per, ctx.ligero ? null : primerNombre(pl?.cliente));
      const sp = local.esperaLlevar[spot];
      if (primera) { per.raiz.position.copy(G(sp[0], sp[1])); per.raiz.rotation.y = Math.PI; }
      else {
        per.raiz.position.copy(G(afueraG[0], afueraG[1]));
        caminar(per, [entradaG, ...rutaDesdeEntrada(sp)], 1.6, () => { per.raiz.rotation.y = Math.PI; });
      }
    }
  }

  /* ---------- Aplicar datos reales ---------- */
  /** Si hay avatares por dibujar, baja sus piezas una sola vez antes de aplicar; si falla, todo sigue con figuras genéricas. */
  function aplicar(nuevo: SalonVivo, primera: boolean) {
    if (motorAvatar || avatarFallo || ctx.ligero || !hayAvatares(nuevo)) { aplicarDatos(nuevo, primera); return; }
    esperando = { d: nuevo, primera: primera || !!esperando?.primera };
    if (cargandoAvatar) return;
    cargandoAvatar = true;
    cargarMotorAvatar()
      .then((m) => { motorAvatar = m; }, () => { avatarFallo = true; })
      .finally(() => {
        cargandoAvatar = false;
        const e = esperando; esperando = null;
        if (e && vivo) aplicarDatos(e.d, e.primera);
      });
  }
  function aplicarDatos(nuevo: SalonVivo, primera: boolean) {
    const previo = datos;
    datos = nuevo;
    const previoMesa = new Map((previo?.mesas ?? []).map((m) => [m.id, m.estado]));
    for (const dm of nuevo.mesas) {
      const m = mesaPorId(dm.id);
      if (!m) continue;
      const ocupada = dm.estado === 'ESPERANDO' || dm.estado === 'COMIENDO' || dm.estado === 'POR_COBRAR';
      const g = grupos.get(m.id);
      if (ocupada && !g) llegarMesa(m, primera);
      else if (!ocupada && g) irseMesa(m, previoMesa.get(m.id) === 'POR_COBRAR');
      if (dm.estado === 'POR_COBRAR' && previoMesa.get(m.id) && previoMesa.get(m.id) !== 'POR_COBRAR' && !primera) encolar({ tipo: 'cuenta', mesaId: m.id });
      const gm = grupos.get(m.id);
      if (ocupada && gm && gm.personas.length) {
        gm.personas[0] = refrescarAvatar(gm.personas[0], dm.pedido?.avatar, `${dm.pedido?.id ?? dm.pedido?.codigo ?? m.id}:0`);
      }
      sincronizarMesa(m);
    }
    // Pedidos que aparecen listos en despacho: campana y a llevarlos
    const nuevosListos = nuevo.despacho.filter((p) => !codigosDespacho.has(p.codigo));
    codigosDespacho = new Set(nuevo.despacho.map((p) => p.codigo));
    for (let i = tareas.length - 1; i >= 0; i--) { const tk = tareas[i]; if ((tk.tipo === 'pedido' || tk.tipo === 'llevar' || tk.tipo === 'delivery') && !codigosDespacho.has(tk.codigo)) tareas.splice(i, 1); }
    aplicarLlevar(nuevo, primera);
    for (const p of nuevosListos) {
      // Una sola entrega por pedido (llave por id), aunque los datos se repitan
      const pasos = planEntrega({ id: p.id, modalidad: p.modalidad, estado: 'LISTO', areas: p.areas }, entregas);
      if (pasos.length === 0) continue;
      if (p.modalidad === 'MESA' && p.mesaIds[0] && mesaPorId(p.mesaIds[0])) encolar({ tipo: 'pedido', codigo: p.codigo, mesaId: p.mesaIds[0] });
      else if (p.modalidad === 'LLEVAR') encolar({ tipo: 'llevar', codigo: p.codigo });
      else if (p.modalidad === 'DELIVERY') encolar({ tipo: 'delivery', codigo: p.codigo });
      if (!primera) {
        sonido.campana();
        const dest = p.modalidad === 'MESA' ? p.mesas[0] ?? 'mesa' : p.modalidad === 'DELIVERY' ? 'delivery' : 'para llevar';
        decir(`¡${p.codigo}, ${dest}, su pedido está listo! 🔔`, 3.5);
      }
    }
    ocultarBandeja();
    // Cocina por área
    const cargaPor = new Map(nuevo.cargaCocina.map((c) => [claveArea(c.area), c.pendientes]));
    for (const z of local.zonas.values()) {
      const n = cargaPor.get(z.clave) ?? 0;
      z.carga = n;
      z.etq.el.className = 'sv-etq sv-etq-area' + (n ? ' activa' : '');
      z.etq.el.innerHTML = `${z.area === 'GENERAL' ? 'COCINA' : z.area}<em>${n ? n + ' en preparación' : 'libre'}</em>`;
    }
    if (!primera && (cargaPor.get('BEBID') ?? 0) > 0) sonido.cafetera();
    if (local.despachoEtq) local.despachoEtq.el.innerHTML = `DESPACHO<em>${nuevo.despacho.length} listos</em>`;
    if (local.cajaEtq) local.cajaEtq.el.innerHTML = `CAJA<em>${nuevo.caja.length} por cobrar</em>`;
    const firma = nuevo.caja.map((p) => p.codigo).join(',');
    if (!primera && firma !== firmaCaja && local.cajero) { local.cajero.trabajando = t + 1.4; sonido.caja(); }
    firmaCaja = firma;
    // Delivery: una moto por pedido en reparto; sale al pasar a reparto y vuelve cuando deja de estarlo
    repartirEnMotos(nuevo, primera);
    aplicarEspera(nuevo, primera);
    sincronizarPersonal(nuevo);
    cocina.aplicar(nuevo);
    sonido.murmullo(nuevo.conteos.personas);
    alCambiar();
  }

  /* ---------- Animación de Capri ---------- */
  const suave = (p: number) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
  function animarCapri(dt: number) {
    if (!capri) return;
    const e = capriEstado, c = capri;
    let p = (t - e.animDesde) / e.animDur;
    if (e.anim !== 'reposo' && p >= 1) { e.anim = 'reposo'; p = 0; }
    const anda = caminando(capriObj), lleva = bandejaC.visible;
    let dZ = -0.18, iZ = 0.18, dX = 0, iX = 0, salto = 0, giro = 0, torsion = 0, habla = 0, feliz = false;
    const ud = capriObj.userData, rr = ud.ritmo || 0, fp = ud.paso || 0;
    if (anda) { dX = Math.sin(fp) * 0.55 * rr; iX = -Math.sin(fp) * 0.55 * rr; salto = Math.abs(Math.cos(fp)) * 0.07 * rr; }
    c.piernas[0].rotation.x = -Math.sin(fp) * 0.6 * rr; c.piernas[1].rotation.x = Math.sin(fp) * 0.6 * rr;
    if (lleva) { dX = -1.35; iX = -1.35; dZ = -0.05; iZ = 0.05; }
    if (!anda && !lleva) switch (e.anim) {
      case 'saludando': dZ = -2.55 + Math.sin(t * 10) * 0.35; habla = 1; break;
      case 'giro': giro = suave(p) * Math.PI * 2; salto = Math.sin(p * Math.PI) * 0.25; dZ = -1.3; iZ = 1.3; feliz = true; break;
      case 'anotando': dX = -1.0 + Math.sin(t * 14) * 0.08; iX = -1.25; dZ = -0.15; iZ = 0.2; habla = 1; break;
      case 'baile': torsion = Math.sin(t * 6) * 0.35; dZ = -1.4 + Math.sin(t * 6) * 0.6; iZ = 1.4 + Math.sin(t * 6) * 0.6; salto = Math.abs(Math.sin(t * 6)) * 0.1; feliz = true; break;
    }
    const k = Math.min(1, dt * 10);
    c.brazoD.rotation.z += (dZ - c.brazoD.rotation.z) * k; c.brazoI.rotation.z += (iZ - c.brazoI.rotation.z) * k;
    c.brazoD.rotation.x += (dX - c.brazoD.rotation.x) * k; c.brazoI.rotation.x += (iX - c.brazoI.rotation.x) * k;
    c.raiz.position.y = salto / 0.44; c.raiz.rotation.y = giro;
    c.cuerpo.rotation.y += (torsion - c.cuerpo.rotation.y) * k;
    c.cuerpo.position.y = Math.sin(t * 2.2) * 0.025;
    c.cabeza.rotation.y = anda ? Math.sin(fp * 0.5) * 0.08 : Math.sin(t * 0.5) * 0.3;
    c.cabeza.rotation.z = Math.sin(t * 1.3) * 0.05;
    const parp = t % 3.7 < 0.12 ? 0.12 : 1;
    // Siempre sonriendo: solo cambia entre sonrisa normal y sonrisa grande, nunca otra expresión
    const cara = t < e.felizHasta || feliz ? 'feliz' : 'normal';
    if (cara === 'feliz') feliz = true;
    c.cejas.forEach((ce, i) => {
      const s = i ? 1 : -1;
      const rz = cara === 'feliz' ? s * 0.12 : 0;
      ce.rotation.z += (rz - ce.rotation.z) * k; ce.position.y += ((cara === 'feliz' ? 0.2 : 0.16) - ce.position.y) * k;
    });
    c.boca.rotation.z = Math.PI; // sonrisa siempre
    c.boca.position.y = -0.16;
    c.gota.visible = false;
    if (c.gota.visible) c.gota.position.y = 0.28 - ((t * 0.5) % 1) * 0.25;
    c.ojos.forEach((o) => { o.scale.y = feliz ? 0.45 : parp; });
    c.boca.scale.y = 1 + (habla || globoC.visible ? (Math.sin(t * 18) * 0.5 + 0.5) * 1.2 : 0) + (cara === 'feliz' ? 0.5 : 0);
    c.boca.scale.x = cara === 'feliz' ? 1.35 : 1;
    bandejaC.position.y = 0.66 + salto;
    c.orbitan.forEach((s) => { const a = t * 1.2 + s.userData.fase; s.position.set(Math.cos(a) * 1.1, 2.3 + Math.sin(a * 2) * 0.2, Math.sin(a) * 1.1); s.rotation.y = t * 3; });
  }

  /** Mientras comen, los vasos bajan de nivel y los platos se vacían (minutos desde que se sirvió la mesa). */
  let proxConsumo = 0;
  function consumir() {
    for (const m of local.mesas) {
      const ts = servidaT.get(m.id);
      if (ts === undefined || !m.comida.children.length) continue;
      const n = nivelConsumo((t - ts) / 60);
      if (Math.abs((nivelDibujado.get(m.id) ?? 1) - n) < 0.02) continue;
      nivelDibujado.set(m.id, n);
      m.comida.children.forEach((h) => aplicarConsumo(h, n));
    }
  }
  const cocina = crearCocinaVisual(ctx, local, sonido);
  ponerCapri(TEMAS.normal);

  return {
    aplicar,
    ponerCapri,
    decir,
    accion,
    capriObj,
    moto: slots[0].moto,
    caminandoMoto: () => slots.some((x) => caminando(x.moto)),
    estaCaminando: caminando,
    /** Qué hace Capri, para el director de cámara (dónde está, si camina, si está en una mesa o en el despacho). */
    focoCapri(): Foco & { pos: V2; rumboY: number; mesa: { centro: V2; personas: V2[] } | null } {
      const ms = meseros[0], tk = ms.tarea, anda = caminando(capriObj);
      const pos = { x: capriObj.position.x, z: capriObj.position.z };
      let cerca: Foco['cerca'] = null, mesa: { centro: V2; personas: V2[] } | null = null;
      if (!anda && tk) {
        const m = local.mesas.find((x) => grupos.has(x.id) && Math.hypot(x.cx - pos.x, x.cz - pos.z) < 3);
        if (m) { cerca = 'mesa'; mesa = { centro: { x: m.cx, z: m.cz }, personas: grupos.get(m.id)!.personas.map((p) => ({ x: p.raiz.position.x, z: p.raiz.position.z })) }; }
        else if (typeof tk === 'object' && tk.tipo === 'delivery' && Math.hypot(capriObj.position.x - G(entradaG[0], entradaG[1]).x, capriObj.position.z - G(entradaG[0], entradaG[1]).z) < 3) {
          // En la puerta: se encuadran Capri y el repartidor
          const e = G(entradaG[0], entradaG[1]);
          const rep = (slots.find((x) => x.codigo === tk.codigo) ?? slots[0]).rep;
          cerca = 'mesa'; mesa = { centro: { x: e.x, z: e.z }, personas: [{ x: rep.raiz.position.x, z: rep.raiz.position.z }] };
        } else if (local.despachoPunto) { const dp = G(local.despachoPunto[0], local.despachoPunto[1]); if (Math.hypot(dp.x - pos.x, dp.z - pos.z) < 2.2) cerca = 'cocina'; }
      }
      const haciaCocina = typeof tk === 'object' && tk !== null && (tk.tipo === 'pedido' || tk.tipo === 'llevar' || tk.tipo === 'delivery') && !bandejaC.visible && !bolsaC.visible && !cajaC.visible;
      return { pos, rumboY: capriObj.rotation.y, caminando: anda, ocupada: !!tk, cerca, rumbo: haciaCocina ? 'cocina' : null, quietoS: 0, mesa };
    },
    comiendo: (p: Persona) => !!p.mesaId && estadoDe(mesaPorId(p.mesaId)!) === 'COMIENDO',
    paso(tt: number, dt: number) {
      t = tt;
      moverAgentes(dt);
      procesarMeseros();
      animarCapri(dt);
      animarGente(gente, t, dt, (p) => !!p.mesaId && !!mesaPorId(p.mesaId) && estadoDe(mesaPorId(p.mesaId)!) === 'COMIENDO');
      if (globoC.visible && t > globoCHasta) globoC.visible = false;
      if (globoCaja.visible && t > globoCajaHasta) globoCaja.visible = false;
      for (const ms of meseros) if (!ms.esCapri && ms.globo.visible && t > ms.globoHasta) ms.globo.visible = false;
      for (const x of slots) if (x.moto.visible && agentes.size && [...agentes].some((a) => a.obj === x.moto)) x.moto.userData.ruedas.forEach((r: THREE.Mesh) => { r.rotation.z -= dt * 14; });
      cocina.paso(t, dt);
      if (t >= proxConsumo) { proxConsumo = t + 2; consumir(); }
      for (const z of local.zonas.values()) z.tortas?.forEach((g, i) => { g.rotation.y = t * (z.carga ? 1.5 : 0.4) + i; });
    },
    resumenMeseros(): ResumenMesero[] {
      return meseros.map((ms) => {
        const tk = ms.tarea;
        const txt = !tk ? 'Libre' : tk === 'paseo' ? 'Visitando mesas' : tk.tipo === 'tomar' ? `Toma el pedido · ${mesaPorId(tk.mesaId)?.nombre ?? ''}` : tk.tipo === 'cuenta' ? `Lleva la cuenta · ${mesaPorId(tk.mesaId)?.nombre ?? ''}` : tk.tipo === 'limpiar' ? `Limpiando ${mesaPorId(tk.mesaId)?.nombre ?? ''}` : tk.tipo === 'llevar' ? `Lleva ${tk.codigo} · para llevar` : tk.tipo === 'delivery' ? `Entrega ${tk.codigo} al repartidor` : `Lleva ${tk.codigo} · ${mesaPorId(tk.mesaId)?.nombre ?? ''}`;
        return { nombre: ms.nombre, esCapri: ms.esCapri, ocupado: !!tk && tk !== 'paseo', texto: txt };
      });
    },
    destruir() { vivo = false; cocina.destruir(); for (const id of timers) clearTimeout(id); timers.clear(); agentes.clear(); },
  };
}

export type Director = ReturnType<typeof crearDirector>;

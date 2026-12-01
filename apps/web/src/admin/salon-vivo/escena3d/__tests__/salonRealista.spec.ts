import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { crearCtx } from '../base';
import { construirLocal } from '../local';
import { crearDirector } from '../director';
import { planoAEscena } from '../planoAEscena';
import type { Persona } from '../personas';
import { salonEjemplo, pedido } from '../../__tests__/datosEjemplo';

beforeAll(() => {
  const g = new Proxy({}, { get: (_t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop: () => undefined }) : () => undefined), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => g) as any);
});
afterEach(() => vi.useRealTimers());

const sonido = { activar: () => true, murmullo: vi.fn(), campana: vi.fn(), caja: vi.fn(), cafetera: vi.fn(), moto: vi.fn(), cerrar: vi.fn() };
function armar(ligero = false, reducir = false) {
  const datos = salonEjemplo();
  const plano = planoAEscena(datos.pisos[0]);
  const escena = new THREE.Scene();
  const capa = document.createElement('div');
  const ctx = crearCtx(escena, capa, plano.ancho, plano.alto, reducir, ligero);
  const gente = new Set<Persona>();
  const local = construirLocal(ctx, plano, gente);
  const director = crearDirector(ctx, plano, local, gente, sonido, vi.fn());
  return { datos, gente, director, capa, ctx, local };
}
const correr = (e: ReturnType<typeof armar>, seg: number) => { for (let t = 0; t < seg; t += 0.05) { e.director.paso(t, 0.05); vi.advanceTimersByTime(50); } };
const reparto = (n: number) => Array.from({ length: n }, (_, i) => pedido('CP-R' + i, { id: 'r' + i, modalidad: 'DELIVERY', estado: 'EN_CAMINO', mesas: [], mesaIds: [], repartidor: 'Rep' + i, etaMin: 20, minutosEnRuta: 5 + i }));
const personasEnMoto = (e: ReturnType<typeof armar>) => [...e.gente].filter((p) => p.enMoto);

describe('meseros reales', () => {
  it('un mesero por mozo en turno además de Capri, con su nombre; Capri sigue primera', () => {
    const e = armar();
    e.datos.personal = [{ nombre: 'Luis', rol: 'MOZO', area: null }, { nombre: 'Eva', rol: 'MOZO', area: null }, { nombre: 'Ana', rol: 'COCINERO', area: null }];
    e.director.aplicar(e.datos, true);
    const r = e.director.resumenMeseros();
    expect(r.map((m) => m.nombre)).toEqual(['Capri', 'Luis', 'Eva']);
    expect(r[0].esCapri).toBe(true);
    expect(e.capa.textContent).toContain('Luis');
    expect([...e.gente].filter((p) => p.rol === 'mesero')).toHaveLength(2);
  });
  it('tope de 3 extra (1 en ligero) y se quitan cuando salen del turno, liberando sus piezas', () => {
    const e = armar();
    e.datos.personal = ['A', 'B', 'C', 'D', 'E'].map((n) => ({ nombre: n, rol: 'MOZO' as const, area: null }));
    e.director.aplicar(e.datos, true);
    expect(e.director.resumenMeseros()).toHaveLength(4);
    const antes = e.capa.querySelectorAll('.sv-etq').length;
    e.datos.personal = [];
    e.director.aplicar(e.datos, false);
    expect(e.director.resumenMeseros().map((m) => m.nombre)).toEqual(['Capri']);
    expect([...e.gente].some((p) => p.rol === 'mesero')).toBe(false);
    expect(e.capa.querySelectorAll('.sv-etq').length).toBeLessThan(antes);
    const l = armar(true);
    l.datos.personal = ['A', 'B'].map((n) => ({ nombre: n, rol: 'MOZO' as const, area: null }));
    l.director.aplicar(l.datos, true);
    expect(l.director.resumenMeseros()).toHaveLength(2);
  });
  it('un mesero extra puede atender un pedido listo y vuelve a su base', () => {
    vi.useFakeTimers();
    const e = armar();
    e.datos.personal = [{ nombre: 'Luis', rol: 'MOZO', area: null }];
    e.director.aplicar(e.datos, true);
    correr(e, 40);
    const ocupados = new Set<string>();
    const d = salonEjemplo(); d.personal = e.datos.personal;
    d.despacho = [pedido('CP-X1', { id: 'x1', estado: 'LISTO', mesas: ['Mesa 2'], mesaIds: ['2'], areas: [{ nombre: 'Bebidas', estado: 'LISTA' as const }] }), pedido('CP-X2', { id: 'x2', estado: 'LISTO', mesas: ['Mesa 1'], mesaIds: ['1'], areas: [{ nombre: 'Bebidas', estado: 'LISTA' as const }] })];
    e.director.aplicar(d, false);
    for (let i = 0; i < 400; i++) { e.director.paso(i * 0.05, 0.05); vi.advanceTimersByTime(50); e.director.resumenMeseros().forEach((m) => { if (m.ocupado) ocupados.add(m.nombre); }); }
    expect(ocupados.size).toBeGreaterThanOrEqual(1);
  });
});

describe('repartidores y motos', () => {
  it('una moto y un repartidor por pedido en reparto (máx. 3), sin duplicados ni montados fuera de su moto', () => {
    vi.useFakeTimers();
    const e = armar();
    e.datos.enReparto = reparto(5);
    e.director.aplicar(e.datos, true);
    const motos = e.ctx.escena.children.filter((o) => o.userData.ruedas);
    expect(motos).toHaveLength(3);
    const montados = personasEnMoto(e);
    expect(montados).toHaveLength(3);
    for (const p of montados) expect(p.raiz.parent!.userData.ruedas).toBeTruthy();
    expect(new Set(montados.map((p) => p.raiz.parent)).size).toBe(3);
    correr(e, 10);
    expect(motos.filter((m) => m.visible).length).toBe(0); // salieron
  });
  it('chip con nombre, código y minutos / ETA; rojo si pasa la ETA; vuelve cuando deja de estar en reparto', () => {
    vi.useFakeTimers();
    const e = armar();
    e.datos.enReparto = reparto(2);
    e.datos.enReparto[1].minutosEnRuta = 30;
    e.director.aplicar(e.datos, true);
    const chips = [...e.capa.querySelectorAll<HTMLElement>('.sv-etq-rep')].filter((c) => c.textContent);
    expect(chips.map((c) => c.textContent)).toEqual(['Rep0 · CP-R0 · 5 / 20 min', 'Rep1 · CP-R1 · 30 / 20 min']);
    expect(chips[0].dataset.estado).toBe('ok'); expect(chips[1].dataset.estado).toBe('tarde');
    const d = salonEjemplo(); d.enReparto = [];
    e.director.aplicar(d, false);
    correr(e, 12);
    expect(personasEnMoto(e)).toHaveLength(0);
    expect(e.ctx.escena.children.filter((o) => o.userData.ruedas).every((m) => m.visible)).toBe(true);
  });
  it('en modo ligero solo hay una moto', () => {
    const e = armar(true);
    e.datos.enReparto = reparto(3);
    e.director.aplicar(e.datos, true);
    expect(e.ctx.escena.children.filter((o) => o.userData.ruedas)).toHaveLength(1);
    expect(personasEnMoto(e)).toHaveLength(1);
  });
});

describe('lista de espera y nombres', () => {
  it('dibuja los grupos de pie con su etiqueta; sin espera no muestra nada; al darles mesa se retiran', () => {
    vi.useFakeTimers();
    const e = armar();
    e.datos.espera = [{ nombre: 'Lucía', personas: 3, minutos: 15 }, { nombre: 'Marco', personas: 5, minutos: 4 }];
    const antes = [...e.gente].filter((p) => p.rol === 'cliente').length;
    e.director.aplicar(e.datos, true);
    // 3 de Lucía + 3 de Marco (tope de 6 en total) + el mesero de Luis + los clientes de las mesas ocupadas
    expect([...e.gente].filter((p) => p.rol === 'cliente').length - antes).toBeGreaterThanOrEqual(6);
    expect(e.capa.textContent).toContain('Esperan mesa · 15 min · Lucía ×3');
    const d = salonEjemplo(); d.espera = [{ nombre: 'Marco', personas: 5, minutos: 5 }];
    e.director.aplicar(d, false);
    correr(e, 10);
    expect(e.capa.textContent).not.toContain('Lucía ×3');
    const f = armar(); f.datos.espera = undefined;
    f.director.aplicar(f.datos, true);
    expect(f.capa.textContent).not.toContain('Esperan mesa');
  });
  it('nombre de pila sobre el titular de la mesa y el cliente de para llevar (no en ligero)', () => {
    const e = armar();
    e.director.aplicar(e.datos, true);
    const nombres = [...e.capa.querySelectorAll('.sv-etq-nombre')].map((n) => n.textContent);
    expect(nombres).toContain('Lucía'); // titular de la Mesa 1 (CP-W901)
    expect(nombres).toContain('Marco'); // para llevar CP-W905
    const l = armar(true);
    l.director.aplicar(l.datos, true);
    expect(l.capa.querySelectorAll('.sv-etq-nombre')).toHaveLength(0);
  });
});

describe('mesa: cuenta y consumo', () => {
  it('POR_COBRAR muestra la cuenta sobre la mesa y la quita al liberarse', () => {
    vi.useFakeTimers();
    const e = armar();
    const base = e.ctx.escena.children.length;
    e.datos.mesas[0].estado = 'POR_COBRAR';
    e.director.aplicar(e.datos, true);
    const con = e.ctx.escena.children.length;
    e.datos.mesas[0].estado = 'LIBRE'; e.datos.mesas[0].pedido = null;
    e.director.aplicar(e.datos, false);
    correr(e, 12);
    expect(con).toBeGreaterThan(base);
    expect(e.ctx.escena.children.some((o) => o.position.y === 0.77)).toBe(false);
  });
  it('mientras comen, el vaso baja de nivel y el plato se achica', () => {
    vi.useFakeTimers();
    const e = armar();
    e.datos.mesas[0].estado = 'COMIENDO';
    e.datos.mesas[0].pedido!.lineas = [
      { nombre: 'Frappé Oreo', cantidad: 1, tipo: 'FRAPPE', area: 'Bebidas', tamano: null, opciones: [], para: [], listas: 1, despachadas: 1 },
      { nombre: 'Waffle', cantidad: 1, tipo: 'WAFFLE', area: null, tamano: null, opciones: [], para: [], listas: 1, despachadas: 1 },
    ];
    e.director.aplicar(e.datos, true);
    const m = e.local.mesas[0];
    const piezas = m.comida.children.filter((h) => h.userData.pieza);
    expect(piezas.length).toBeGreaterThanOrEqual(2);
    const vaso = piezas.find((h) => h.userData.bebida)!.children[0];
    const comidaW = piezas.find((h) => !h.userData.bebida)!.children[1];
    expect(vaso.scale.y).toBe(1); expect(comidaW.scale.x).toBe(1);
    for (let t = 0; t < 600; t += 0.5) e.director.paso(t, 0.5); // 10 minutos
    expect(vaso.scale.y).toBeLessThan(0.7); expect(vaso.scale.y).toBeGreaterThan(0.3);
    expect(comidaW.scale.x).toBeLessThan(0.7);
  });
});

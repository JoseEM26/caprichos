import { describe, expect, it } from 'vitest';
import { DURACION_CORTE, ESPERA_ORBITA, MIN_CAMBIO, avanzarCine, cineInicial, poseDeEstado, poseOrbita, siguienteEstado, type Foco, type Mundo } from '../camaraDirector';
import { crearDetectorFps } from '../calidad';
import { poseSeguida, seguirPedido, type PuntosSeguir } from '../seguirPedido';
import { pedido, salonEjemplo } from '../../__tests__/datosEjemplo';
import type { SalonVivo } from '../../salonVivoApi';

const mundo: Mundo = { ancho: 20, alto: 12, fov: 40, aspecto: 16 / 9, libre: () => true, general: { pos: [0, 17, 16], obj: [0, 0, 1] } };
const foco = (o: Partial<Foco> = {}): Foco => ({ caminando: false, ocupada: false, cerca: null, rumbo: null, quietoS: 0, ...o });

describe('seguirPedido', () => {
  const base = (): SalonVivo => ({ ...salonEjemplo(), caja: [], cocina: [], despacho: [], enReparto: [], mesas: [] });
  const conAreas = (codigo: string, areas: Array<[string, 'PENDIENTE' | 'LISTA']>) => pedido(codigo, { areas: areas.map(([nombre, estado]) => ({ nombre, estado })) }) as never;
  it('sigue la etapa real y el área pendiente', () => {
    const d = base();
    d.caja = [pedido('CP-1') as never];
    expect(seguirPedido(d, 'CP-1')).toEqual({ etapa: 'CAJA', destino: { tipo: 'caja' } });
    d.caja = []; d.cocina = [conAreas('CP-1', [['BEBIDAS', 'LISTA'], ['SALADOS', 'PENDIENTE']])];
    expect(seguirPedido(d, 'CP-1')).toEqual({ etapa: 'COCINA', destino: { tipo: 'cocina', area: 'SALADOS' } });
    d.cocina = []; d.despacho = [pedido('CP-1') as never];
    expect(seguirPedido(d, 'CP-1')?.destino).toEqual({ tipo: 'despacho' });
    d.despacho = []; d.mesas = [{ id: 'm1', pedido: { codigo: 'CP-1' } } as never];
    expect(seguirPedido(d, 'CP-1')).toEqual({ etapa: 'EN_MESA', destino: { tipo: 'mesa', mesaId: 'm1' } });
    d.mesas = []; d.enReparto = [pedido('CP-1') as never];
    expect(seguirPedido(d, 'CP-1')?.destino).toEqual({ tipo: 'puerta' });
  });
  it('si el pedido desaparece, null', () => { expect(seguirPedido(base(), 'CP-9')).toBeNull(); });
  it('en despacho con Capri llevándolo, la cámara la sigue a ella', () => {
    const p: PuntosSeguir = { caja: { x: -5, z: 0 }, despacho: { x: 5, z: 0 }, puerta: { x: 9, z: 0 }, cocina: { x: 0, z: -4 }, zona: () => null, mesa: () => null, capri: { x: 1, z: 1 }, rumbo: 0, capriLleva: true };
    const quieta = poseSeguida({ tipo: 'despacho' }, { ...p, capriLleva: false }, mundo);
    const lleva = poseSeguida({ tipo: 'despacho' }, p, mundo);
    expect(lleva.obj[0]).toBe(1);
    expect(quieta.obj[0]).toBe(5);
  });
});

describe('cámara cine', () => {
  it('el primer llamado solo toma la foto: sin cortes', () => {
    expect(avanzarCine(cineInicial(), ['A'], ['M'], 0).corte).toBeNull();
  });
  it('pedido nuevo en cocina: corte de 2.5 s y vuelve', () => {
    let e = avanzarCine(cineInicial(), ['A'], [], 0);
    e = avanzarCine(e, ['A', 'B'], [], 10);
    expect(e.corte).toEqual({ tipo: 'COCINA', hasta: 10 + DURACION_CORTE.COCINA });
    e = avanzarCine(e, ['A', 'B'], [], 12.6);
    expect(e.corte).toBeNull();
  });
  it('moto que sale: plano de la entrada de 3 s', () => {
    let e = avanzarCine(cineInicial(), [], [], 0);
    e = avanzarCine(e, [], ['M1'], 10);
    expect(e.corte).toEqual({ tipo: 'ENTRADA', hasta: 13 });
  });
  it('nunca dos cambios de pose en menos de 2.5 s: el evento espera', () => {
    let e = avanzarCine(cineInicial(), [], [], 0);
    e = avanzarCine(e, ['A'], [], 10); // corte hasta 12.5
    e = avanzarCine(e, ['A'], ['M'], 11); // moto nueva: queda pendiente
    expect(e.corte?.tipo).toBe('COCINA');
    expect(e.pendiente).toBe('ENTRADA');
    e = avanzarCine(e, ['A'], ['M'], 12.6); // corte terminó en 12.6: aún no pasaron 2.5 s
    expect(e.corte).toBeNull();
    e = avanzarCine(e, ['A'], ['M'], 12.6 + MIN_CAMBIO);
    expect(e.corte?.tipo).toBe('ENTRADA');
  });
  it('respeta el cambio reciente del director', () => {
    let e = avanzarCine(cineInicial(), [], [], 0);
    e = avanzarCine(e, ['A'], [], 10, 9);
    expect(e.corte).toBeNull();
    e = avanzarCine(e, ['A'], [], 11.5, 9);
    expect(e.corte?.tipo).toBe('COCINA');
  });
  it('tranquilo más de 20 s: el panorama pasa a órbita lenta sin cambiar de estado', () => {
    const e = { estado: 'PANORAMA' as const, capri: { x: 0, z: 0 }, rumbo: 0, cocina: { x: 0, z: -4 }, t: 7 };
    expect(poseDeEstado({ ...e, quietoS: 5 }, mundo)).toEqual(mundo.general);
    expect(poseDeEstado({ ...e, quietoS: ESPERA_ORBITA + 1 }, mundo)).toEqual(poseOrbita(7, mundo));
    expect(siguienteEstado({ estado: 'PANORAMA', desde: 0 }, foco({ quietoS: 99 }), 10).estado).toBe('PANORAMA');
  });
  it('la órbita se mueve suave, mantiene altura y distancia al centro', () => {
    const a = poseOrbita(0, mundo), b = poseOrbita(10, mundo);
    expect(a.pos).not.toEqual(b.pos);
    expect(b.pos[1]).toBe(17);
    const dist = (p: number[]) => Math.hypot(p[0] - 0, p[2] - 1);
    expect(dist(b.pos)).toBeCloseTo(dist(mundo.general.pos), 5);
    expect(Math.hypot(...a.pos.map((v, i) => v - poseOrbita(0.1, mundo).pos[i]))).toBeLessThan(0.2);
  });
});

describe('detector de fps', () => {
  const correr = (fps: number, seg: number, det = crearDetectorFps()) => {
    let avisos = 0, t = 100;
    for (let i = 0; i < seg * fps; i++) { t += 1 / fps; if (det.muestra(t, 1 / fps)) avisos++; }
    return avisos;
  };
  it('60 fps: no avisa', () => { expect(correr(60, 30)).toBe(0); });
  it('15 fps sostenidos: avisa una sola vez, tras ~9 s', () => {
    const d = crearDetectorFps();
    expect(correr(15, 7, d)).toBe(0);
    expect(correr(15, 30, d)).toBe(1);
  });
  it('un bajón corto no cuenta', () => {
    const d = crearDetectorFps();
    expect(correr(10, 4, d) + correr(60, 20, d)).toBe(0);
  });
  it('una pausa larga (pestaña oculta) no cuenta como lentitud', () => {
    const d = crearDetectorFps();
    correr(60, 5, d);
    expect(d.muestra(1000, 30)).toBe(false);
  });
});

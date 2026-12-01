/**
 * «Seguir este pedido»: lógica pura (sin three). Dado el salón y un código dice en qué etapa REAL va el pedido y
 * hacia dónde debe mirar la cámara. Si el pedido ya no está en los datos devuelve null (se deja de seguir solo).
 */
import { poseCocina, poseMesa, poseSiguiendo, type Mundo, type Pose, type V2 } from './camaraDirector';
import type { SalonVivo } from '../salonVivoApi';

export type EtapaSeguida = 'CAJA' | 'COCINA' | 'LISTO' | 'EN_MESA' | 'EN_RUTA';
export type DestinoSeguido =
  | { tipo: 'caja' }
  | { tipo: 'cocina'; area: string | null }
  | { tipo: 'despacho' }
  | { tipo: 'mesa'; mesaId: string | null }
  | { tipo: 'puerta' };

export const ETAPA_TEXTO: Record<EtapaSeguida, string> = {
  CAJA: 'En caja', COCINA: 'En cocina', LISTO: 'Listo en despacho', EN_MESA: 'En la mesa', EN_RUTA: 'En reparto',
};

/** La etapa más avanzada en que aparece el código (reparto, despacho, cocina, caja, mesa). */
export function seguirPedido(d: SalonVivo, codigo: string): { etapa: EtapaSeguida; destino: DestinoSeguido } | null {
  const en = (l: SalonVivo['caja']) => l.find((p) => p.codigo === codigo);
  const rep = en(d.enReparto);
  if (rep) return { etapa: 'EN_RUTA', destino: { tipo: 'puerta' } };
  const des = en(d.despacho);
  if (des) return { etapa: 'LISTO', destino: { tipo: 'despacho' } };
  const coc = en(d.cocina);
  if (coc) return { etapa: 'COCINA', destino: { tipo: 'cocina', area: (coc.areas.find((a) => a.estado === 'PENDIENTE') ?? coc.areas[0])?.nombre ?? null } };
  if (en(d.caja)) return { etapa: 'CAJA', destino: { tipo: 'caja' } };
  const mesa = d.mesas.find((m) => m.pedido?.codigo === codigo);
  if (mesa) return { etapa: 'EN_MESA', destino: { tipo: 'mesa', mesaId: mesa.id } };
  return null;
}

export interface PuntosSeguir {
  caja: V2; despacho: V2; puerta: V2; cocina: V2;
  /** Posición de la zona de cocina de un área (null si no existe) */
  zona: (area: string | null) => V2 | null;
  mesa: (id: string | null) => V2 | null;
  capri: V2; rumbo: number;
  /** Capri camina con una tarea (lleva algo): mientras tanto la cámara la acompaña */
  capriLleva: boolean;
}

/** La pose de cámara para el destino. Listo en despacho + Capri llevándolo = sigue a Capri. */
export function poseSeguida(dest: DestinoSeguido, p: PuntosSeguir, m: Mundo, camaraActual?: V2): Pose {
  if (dest.tipo === 'despacho' && p.capriLleva) return poseSiguiendo(p.capri, p.rumbo, m);
  if (dest.tipo === 'mesa') {
    const c = p.mesa(dest.mesaId) ?? p.capri;
    return poseMesa(c, c, [], m, camaraActual);
  }
  const punto = dest.tipo === 'caja' ? p.caja : dest.tipo === 'despacho' ? p.despacho : dest.tipo === 'puerta' ? p.puerta : (p.zona(dest.area) ?? p.cocina);
  return poseCocina(punto, punto, m);
}

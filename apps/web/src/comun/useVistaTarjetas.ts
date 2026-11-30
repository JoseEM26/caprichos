import type { CSSProperties } from 'react';

/** Zoom fijo de las tarjetas (decisión del dueño): siempre 70 %, sin controles para cambiarlo. */
export const ZOOM_FIJO = 0.7;

export interface VistaTarjetas {
  columnas: 'auto';
  zoom: number;
  comoda: false;
  /** Clases del contenedor de tarjetas (sin columnas fijas ni densidad cómoda). */
  clase: string;
  /** Estilo del contenedor de tarjetas: el zoom fijo. */
  estilo: CSSProperties;
}

const VISTA: VistaTarjetas = { columnas: 'auto', zoom: ZOOM_FIJO, comoda: false, clase: '', estilo: { zoom: ZOOM_FIJO } };

/** Cómo se ven las tarjetas de una pantalla (Cocina, Pedidos): siempre compactas, columnas automáticas y zoom 70 %. */
export function useVistaTarjetas(_clave: string): VistaTarjetas {
  return VISTA;
}

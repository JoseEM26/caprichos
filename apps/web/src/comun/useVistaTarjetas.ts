import type { CSSProperties } from 'react';

/** Las tarjetas se ven al tamaño de siempre (decisión del dueño): sin zoom, sin columnas fijas, sin densidad. */
export const ZOOM_FIJO = 1;

export interface VistaTarjetas {
  columnas: 'auto';
  zoom: number;
  comoda: false;
  clase: string;
  estilo: CSSProperties;
}

const VISTA: VistaTarjetas = { columnas: 'auto', zoom: ZOOM_FIJO, comoda: false, clase: '', estilo: {} };

/** Cómo se ven las tarjetas de una pantalla (Cocina, Pedidos): tamaño original, columnas automáticas. */
export function useVistaTarjetas(_clave: string): VistaTarjetas {
  return VISTA;
}

import { useCallback, useState } from 'react';
import type { CSSProperties } from 'react';

export type ColumnasVista = 'auto' | 2 | 3 | 4 | 5 | 6;
export const COLUMNAS_VISTA: readonly ColumnasVista[] = ['auto', 2, 3, 4, 5, 6];
export const ZOOM_MIN = 0.7;
export const ZOOM_MAX = 1.3;

export interface VistaTarjetas {
  /** «auto» = las que quepan; un número fija cuántas tarjetas van por fila. */
  columnas: ColumnasVista;
  /** 0.7 a 1.3 (zoom de las tarjetas). */
  zoom: number;
  /** false = compacta (por defecto, caben más a la vez); true = cómoda (más aire). */
  comoda: boolean;
  setColumnas: (c: ColumnasVista) => void;
  setZoom: (z: number) => void;
  setComoda: (c: boolean) => void;
  /** Clases del contenedor de tarjetas: `vt-fija` si hay columnas fijas, `vt-comoda` si es cómoda. */
  clase: string;
  /** Estilo del contenedor: zoom y `--vt-cols`. */
  estilo: CSSProperties;
}

const leer = (clave: string): { columnas?: unknown; zoom?: unknown; comoda?: unknown } => {
  try {
    const t = window.localStorage.getItem(`caprichos.vista.${clave}`);
    return t ? JSON.parse(t) : {};
  } catch {
    return {};
  }
};

const normCols = (v: unknown): ColumnasVista => (COLUMNAS_VISTA.includes(v as ColumnasVista) ? (v as ColumnasVista) : 'auto');
const normZoom = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(n * 100) / 100)) : 1;
};

/**
 * Cómo se ven las tarjetas de una pantalla (Cocina, Pedidos): cuántas por fila, zoom y densidad. Se recuerda en
 * este equipo por `clave` (una por pantalla). Sin almacenamiento disponible vale solo en la sesión.
 */
export function useVistaTarjetas(clave: string): VistaTarjetas {
  const [v, setV] = useState(() => {
    const g = leer(clave);
    return { columnas: normCols(g.columnas), zoom: normZoom(g.zoom), comoda: g.comoda === true };
  });
  const guardar = useCallback(
    (sig: typeof v) => {
      setV(sig);
      try {
        window.localStorage.setItem(`caprichos.vista.${clave}`, JSON.stringify(sig));
      } catch {
        /* sin almacenamiento: solo esta sesión */
      }
    },
    [clave],
  );
  const fija = v.columnas !== 'auto';
  return {
    ...v,
    setColumnas: (c) => guardar({ ...v, columnas: c }),
    setZoom: (z) => guardar({ ...v, zoom: normZoom(z) }),
    setComoda: (c) => guardar({ ...v, comoda: c }),
    clase: `${fija ? 'vt-fija ' : ''}${v.comoda ? 'vt-comoda' : ''}`.trim(),
    estilo: { zoom: v.zoom, ['--vt-cols' as string]: fija ? v.columnas : undefined } as CSSProperties,
  };
}

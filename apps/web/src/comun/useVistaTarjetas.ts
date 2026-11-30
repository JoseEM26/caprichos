import { useCallback, useState } from 'react';
import type { CSSProperties } from 'react';

export type ColumnasVista = 'auto' | 2 | 3 | 4 | 5 | 6;
export const COLUMNAS_VISTA: readonly ColumnasVista[] = ['auto', 2, 3, 4, 5, 6];
/** Zoom fijo de las tarjetas (decisión del dueño): siempre 70 %, sin control para cambiarlo. */
export const ZOOM_FIJO = 0.7;

export interface VistaTarjetas {
  /** «auto» = las que quepan; un número fija cuántas tarjetas van por fila. */
  columnas: ColumnasVista;
  /** Zoom de las tarjetas: siempre 0.7. */
  zoom: number;
  /** false = compacta (por defecto, caben más a la vez); true = cómoda (más aire). */
  comoda: boolean;
  setColumnas: (c: ColumnasVista) => void;
  setComoda: (c: boolean) => void;
  /** Clases del contenedor de tarjetas: `vt-fija` si hay columnas fijas, `vt-comoda` si es cómoda. */
  clase: string;
  /** Estilo del contenedor: zoom y `--vt-cols`. */
  estilo: CSSProperties;
}

const leer = (clave: string): { columnas?: unknown; comoda?: unknown } => {
  try {
    const t = window.localStorage.getItem(`caprichos.vista.${clave}`);
    return t ? JSON.parse(t) : {};
  } catch {
    return {};
  }
};

const normCols = (v: unknown): ColumnasVista => (COLUMNAS_VISTA.includes(v as ColumnasVista) ? (v as ColumnasVista) : 'auto');

/**
 * Cómo se ven las tarjetas de una pantalla (Cocina, Pedidos): cuántas por fila, zoom y densidad. Se recuerda en
 * este equipo por `clave` (una por pantalla). Sin almacenamiento disponible vale solo en la sesión.
 */
export function useVistaTarjetas(clave: string): VistaTarjetas {
  const [v, setV] = useState(() => {
    const g = leer(clave);
    return { columnas: normCols(g.columnas), zoom: ZOOM_FIJO, comoda: g.comoda === true };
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
    setComoda: (c) => guardar({ ...v, comoda: c }),
    clase: `${fija ? 'vt-fija ' : ''}${v.comoda ? 'vt-comoda' : ''}`.trim(),
    estilo: { zoom: v.zoom, ['--vt-cols' as string]: fija ? v.columnas : undefined } as CSSProperties,
  };
}

import { useEffect, useState } from 'react';

export interface Cuadricula { columnas: number; porPagina: number }

/**
 * Columnas por ancho de ventana y filas visibles: el tamaño de página es columnas × filas,
 * así nunca queda una fila incompleta. Celular 1×6, tablet 2×4, PC 4×3 desde 1280, 5×3 desde 1600, 6×3 desde 2200, 7×3 desde 2500.
 * `fijas` (1–6) reemplaza las columnas automáticas; con zoom z (0.7–1.3) el ancho cuenta como w/z (más zoom, menos columnas).
 * Tope de pantalla chica igual que la clase `vt-fija`: ≤560 px 1 columna, ≤900 px 2.
 */
export function cuadriculaPorAncho(w: number, fijas: 'auto' | number = 'auto', zoom = 1): Cuadricula {
  const we = w / zoom;
  const auto = we >= 2300 ? 7 : we >= 1900 ? 6 : we >= 1600 ? 5 : we >= 1280 ? 4 : we >= 700 ? 2 : 1;
  const tope = w <= 560 ? 1 : w <= 900 ? 2 : 7;
  const columnas = Math.min(fijas === 'auto' ? auto : fijas, tope);
  const filas = we >= 1280 ? 3 : we >= 700 ? 4 : 6;
  return { columnas, porPagina: columnas * filas };
}

const anchoActual = () => (typeof window === 'undefined' ? 1024 : window.innerWidth);

export function useCuadricula(fijas: 'auto' | number = 'auto', zoom = 1): Cuadricula {
  const [c, setC] = useState(() => cuadriculaPorAncho(anchoActual(), fijas, zoom));
  useEffect(() => {
    const f = () => setC((a) => {
      const n = cuadriculaPorAncho(anchoActual(), fijas, zoom);
      return n.columnas === a.columnas && n.porPagina === a.porPagina ? a : n;
    });
    f();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, [fijas, zoom]);
  return c;
}

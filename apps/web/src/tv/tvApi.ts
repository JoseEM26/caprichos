import { ErrorApi } from '../comun/api';

/** Vistas que una TV puede mostrar sin sesión (iguales a las de la API). */
export type VistaTv = 'SALON_VIVO' | 'COCINA' | 'PANTALLA_LOCAL';

export interface EstadoTv {
  vinculada: boolean;
  activa: boolean;
  vista: VistaTv | null;
  areaId: string | null;
  nombre: string;
}

export interface CodigoTv {
  codigo: string;
  expiraEn: string;
  llave: string;
}

const CLAVE = (vista: VistaTv) => `caprichos_tv_llave_${vista}`;

export function leerLlave(vista: VistaTv): string | null {
  try {
    return window.localStorage.getItem(CLAVE(vista));
  } catch {
    return null;
  }
}

export function guardarLlave(vista: VistaTv, llave: string): void {
  try {
    window.localStorage.setItem(CLAVE(vista), llave);
  } catch {
    // sin almacenamiento: la TV pedirá un código cada vez que se recargue
  }
}

export function borrarLlave(vista: VistaTv): void {
  try {
    window.localStorage.removeItem(CLAVE(vista));
  } catch {
    // nada que borrar
  }
}

/** Pedido de la TV a la API pública. Sin cookies ni renovación de sesión: solo la llave de la pantalla. */
export async function tvFetch<T>(ruta: string, llave?: string | null, cuerpo?: unknown): Promise<T> {
  const res = await fetch(ruta, {
    method: cuerpo === undefined ? 'GET' : 'POST',
    headers: {
      Accept: 'application/json',
      ...(cuerpo === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(llave ? { Authorization: `Bearer ${llave}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    cache: 'no-store',
  });
  if (!res.ok) {
    let d: any = null;
    try {
      d = await res.json();
    } catch {
      // no era JSON
    }
    throw new ErrorApi(d?.codigo || 'ERROR_API', d?.mensaje || res.statusText || 'Error', res.status, d);
  }
  return (await res.json()) as T;
}

export const tvApi = {
  pedirCodigo: (vista: VistaTv) => tvFetch<CodigoTv>('/carta/tv/codigo', null, { vista }),
  estado: (llave: string) => tvFetch<EstadoTv>('/carta/tv/estado', llave),
};

/** true si la API dice que la llave ya no sirve (pantalla desactivada o desconocida): hay que pedir otro código. */
export const llaveRevocada = (e: unknown): boolean => (e as { statusCode?: number } | null)?.statusCode === 401;

/** Pasa por cada bloque SSE completo («event: x») de un texto acumulado; devuelve lo que sobra. */
export function leerBloquesSse(acum: string, alEvento: (evento: string) => void): string {
  const bloques = acum.split('\n\n');
  const resto = bloques.pop() ?? '';
  for (const b of bloques) {
    const ev = /^event:\s*(.+)$/m.exec(b);
    if (ev) alEvento(ev[1].trim());
  }
  return resto;
}

/**
 * Canal de avisos de la TV (SSE). EventSource no manda cabeceras, así que se lee con fetch + stream y la llave va en
 * Authorization. `alCambio` se llama por cada «cambio»; `alEstado(false)` cuando se cae (se reintenta solo cada 10 s).
 */
export function escucharCambiosTv(
  ruta: string,
  llave: string,
  h: { alCambio: () => void; alEstado: (activo: boolean) => void; alRevocada?: () => void },
): () => void {
  const ctl = new AbortController();
  let parar = false;
  void (async () => {
    while (!parar) {
      try {
        const res = await fetch(ruta, { headers: { Accept: 'text/event-stream', Authorization: `Bearer ${llave}` }, cache: 'no-store', signal: ctl.signal });
        if (res.status === 401) { h.alRevocada?.(); return; }
        if (!res.ok || !res.body) throw new Error(String(res.status));
        const lector = res.body.getReader();
        const dec = new TextDecoder();
        let acum = '';
        for (;;) {
          const { done, value } = await lector.read();
          if (done) break;
          acum = leerBloquesSse(acum + dec.decode(value, { stream: true }), (ev) => {
            if (ev === 'listo' || ev === 'latido') h.alEstado(true);
            if (ev === 'cambio') h.alCambio();
          });
        }
      } catch {
        // caída o corte: se avisa y se reintenta
      }
      if (parar) return;
      h.alEstado(false);
      await new Promise((r) => setTimeout(r, 10_000));
    }
  })();
  return () => { parar = true; ctl.abort(); };
}

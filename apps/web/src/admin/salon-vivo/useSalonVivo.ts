import { useCallback, useEffect, useRef, useState } from 'react';
import { useTiempoReal } from '../../comun/socket';
import { movimientos } from './movimientos';
import { salonVivoApi, type SalonVivo } from './salonVivoApi';
import type { AccesoTv } from '../../tv/PuertaTv';
import { escucharCambiosTv, llaveRevocada, tvFetch } from '../../tv/tvApi';

export interface Movimiento { hora: string; texto: string }

const EVENTOS = ['pedido:estado', 'pedido:nuevo', 'pedido:progreso', 'pedido:pago', 'salon:mesa', 'salon:listo', 'salon:espera', 'cocina:comanda', 'reserva:cambio', 'plano:cambio'] as const;
const SONDEO_MS = 8000;
/** TV sin sesión y sin canal de avisos: sondea seguido. Con el canal activo basta un respaldo lento. */
const SONDEO_TV_MS = 5000;
const SONDEO_TV_CON_AVISOS_MS = 15000;
const ANTIRREBOTE_TV_MS = 600;

const hhmm = () => new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Lima' }).format(new Date());

/** Datos del salón en vivo: se piden al abrir, con cada evento en tiempo real y cada 8 s como respaldo. */
export function useSalonVivo(intervaloMs: number = SONDEO_MS, acceso?: AccesoTv) {
  const llave = acceso?.llave ?? null;
  const revocada = useRef(acceso?.revocada);
  revocada.current = acceso?.revocada;
  const [datos, setDatos] = useState<SalonVivo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [bitacora, setBitacora] = useState<Movimiento[]>([]);
  const [avisos, setAvisos] = useState(false);
  const previo = useRef<SalonVivo | null>(null);
  const huella = useRef('');

  const cargar = useCallback(async (porEvento: boolean | unknown = false) => {
    try {
      const d = llave ? await tvFetch<SalonVivo>('/carta/tv/salon-vivo', llave) : await salonVivoApi.obtener();
      setError(null);
      // Sin cambios no se vuelve a pintar ni a recalcular la escena (la TV pide cada pocos segundos)
      const h = JSON.stringify(d);
      if (h === huella.current) return;
      huella.current = h;
      const nuevos = movimientos(previo.current, d, { conLineas: porEvento === true });
      previo.current = d;
      setDatos(d);
      if (nuevos.length) setBitacora((b) => [...nuevos.map((texto) => ({ hora: hhmm(), texto })).reverse(), ...b].slice(0, 8));
    } catch (e: any) {
      if (llave && llaveRevocada(e)) revocada.current?.();
      setError(e?.message || 'No se pudo cargar el salón en vivo.');
    } finally {
      setCargando(false);
    }
  }, [llave]);

  useEffect(() => { void cargar(); }, [cargar]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState !== 'hidden') void cargar(); }, llave ? (avisos ? SONDEO_TV_CON_AVISOS_MS : SONDEO_TV_MS) : intervaloMs);
    return () => clearInterval(id);
  }, [cargar, intervaloMs, llave, avisos]);
  useTiempoReal(llave ? [] : EVENTOS, () => void cargar(true), 1200);

  // TV con llave: canal SSE de solo lectura; cada «cambio» pide el payload completo (con antirrebote)
  useEffect(() => {
    if (!llave) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const parar = escucharCambiosTv('/carta/tv/salon-vivo/eventos', llave, {
      alCambio: () => {
        if (t) clearTimeout(t);
        t = setTimeout(() => { t = null; void cargar(true); }, ANTIRREBOTE_TV_MS);
      },
      alEstado: setAvisos,
      alRevocada: () => revocada.current?.(),
    });
    return () => { if (t) clearTimeout(t); parar(); setAvisos(false); };
  }, [llave, cargar]);

  return { datos, error, cargando, bitacora, recargar: () => cargar(), camaraRemota: datos?.camaraRemota ?? null };
}

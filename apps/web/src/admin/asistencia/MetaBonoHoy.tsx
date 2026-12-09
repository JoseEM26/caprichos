import { useEffect, useState } from 'react';
import { api } from '../../comun/api';

interface MetaBono { visible: boolean; simulado?: boolean; nivel?: string | null; siguiente?: string | null; falta?: number | null; porcentaje?: number }

const soles = (n: number) => `S/ ${n.toLocaleString('es-PE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const CADA_MS = 60_000;

/**
 * Meta del bono por rendimiento del día, en vivo, solo para quien marcó asistencia hoy: «Faltan S/ X para BONO GOLD».
 * El servidor no manda la venta ni los montos del bono; si no hay escala o no marcó, no se pinta nada.
 */
export function MetaBonoHoy() {
  const [meta, setMeta] = useState<MetaBono | null>(null);
  useEffect(() => {
    let vigente = true;
    const cargar = () => {
      api.get<MetaBono>('/admin/mi-asistencia/bono').then((m) => vigente && setMeta(m)).catch(() => vigente && setMeta(null));
    };
    cargar();
    const cada = setInterval(cargar, CADA_MS);
    return () => {
      vigente = false;
      clearInterval(cada);
    };
  }, []);
  if (!meta?.visible) return null;
  const siguiente = meta.siguiente?.toUpperCase();
  return (
    <section
      data-testid="meta-bono-hoy"
      aria-label="Meta del bono de hoy"
      style={{ border: '1.5px solid var(--cp-gold)', background: 'var(--cp-cream)', color: 'var(--cp-navy)', borderRadius: 14, padding: '10px 14px', fontWeight: 700, display: 'flex', flexDirection: 'column', gap: 2 }}
    >
      {siguiente && meta.falta != null ? (
        <span>🏆 Faltan {soles(meta.falta)} para BONO {siguiente}</span>
      ) : (
        <span>🏆 ¡Llegaron al BONO {meta.nivel?.toUpperCase()} de hoy!</span>
      )}
      {typeof meta.porcentaje === 'number' && (
        <div
          role="progressbar"
          aria-label="Avance hacia el siguiente bono"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={meta.porcentaje}
          style={{ height: 14, borderRadius: 9999, background: 'var(--cp-sand)', overflow: 'hidden', marginTop: 4 }}
        >
          <div style={{ width: `${meta.porcentaje}%`, height: '100%', background: 'var(--cp-orange)', transition: 'width .4s' }} />
        </div>
      )}
      {typeof meta.porcentaje === 'number' && (
        <small data-testid="meta-bono-porcentaje" style={{ fontWeight: 600 }}>
          {siguiente ? `Van al ${meta.porcentaje}% del BONO ${siguiente}` : 'Meta del día cumplida'}
          {meta.nivel ? ` · hoy van en ${meta.nivel}` : ''}
        </small>
      )}
      {meta.simulado && (
        <small data-testid="meta-bono-simulado" style={{ fontWeight: 600, color: 'var(--cp-rust)' }}>
          SIMULADO · prueba que solo ve el administrador; no cuenta para la planilla
        </small>
      )}
    </section>
  );
}

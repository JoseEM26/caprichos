import { useEffect, useState } from 'react';
import { api } from '../../comun/api';
import { BanderasBono, NivelBandera } from './BanderasBono';

interface MetaBono { visible: boolean; simulado?: boolean; nivel?: string | null; siguiente?: string | null; falta?: number | null; porcentaje?: number; avanceBarra?: number; niveles?: NivelBandera[]; venta?: number }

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
      style={{ border: '1.5px solid var(--cp-gold)', background: 'var(--cp-cream)', color: 'var(--cp-navy)', borderRadius: 16, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <strong style={{ fontSize: 15 }}>🏆 Bono del día</strong>
        {meta.simulado && (
          <span data-testid="meta-bono-simulado" style={{ fontSize: 11, fontWeight: 800, color: 'var(--cp-rust)', border: '1.5px solid var(--cp-rust)', borderRadius: 9999, padding: '1px 8px' }}>
            SIMULADO · solo la ve el administrador
          </span>
        )}
      </div>
      {siguiente && meta.falta != null ? (
        <span style={{ fontWeight: 700 }}>Faltan {soles(meta.falta)} para BONO {siguiente}</span>
      ) : (
        <span style={{ fontWeight: 700 }}>¡Llegaron al BONO {meta.nivel?.toUpperCase()} de hoy!</span>
      )}
      {meta.niveles && meta.niveles.length > 0 && typeof meta.avanceBarra === 'number' ? (
        <BanderasBono niveles={meta.niveles} avance={meta.avanceBarra} />
      ) : null}
      {typeof meta.porcentaje === 'number' && (
        <small data-testid="meta-bono-porcentaje" style={{ fontWeight: 600 }}>
          {siguiente ? `Van al ${meta.porcentaje}% del BONO ${siguiente}` : 'Meta del día cumplida'}
          {meta.nivel ? ` · hoy van en ${meta.nivel}` : ''}
          {meta.venta != null ? ` · venta de hoy ${soles(meta.venta)}` : ''}
        </small>
      )}
      {meta.simulado && <small style={{ color: 'var(--cp-soft)' }}>No cuenta para la planilla: es solo para ver el avance.</small>}
    </section>
  );
}

export interface NivelBandera { nombre: string; alcanzado: boolean; ventaMinima?: number; bono?: number }

const soles = (n: number) => `S/ ${n.toLocaleString('es-PE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** Un nivel por bandera: color propio y cuál es la meta más alta. */
const COLOR_NIVEL = ['#C98B2B', '#6B7A8C', '#2F7FA8'];

/**
 * Barra con una bandera por nivel (Gold, Platinum, Diamond). Cada nivel ocupa un tramo del mismo ancho y la barra se llena
 * hasta donde van: la bandera se enciende al alcanzar el nivel. `avance` va de 0 a 100 sobre toda la barra.
 * Con montos (solo para el administrador) cada bandera dice cuánto pide y cuánto paga.
 */
export function BanderasBono({ niveles, avance }: { niveles: NivelBandera[]; avance: number }) {
  if (niveles.length === 0) return null;
  return (
    <div data-testid="banderas-bono" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div
        role="progressbar"
        aria-label="Avance hacia el bono más alto"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={avance}
        style={{ position: 'relative', height: 16, borderRadius: 9999, background: 'var(--cp-sand)', overflow: 'hidden' }}
      >
        <div style={{ width: `${avance}%`, height: '100%', background: 'linear-gradient(90deg, var(--cp-orange), var(--cp-gold))', transition: 'width .5s' }} />
        {niveles.slice(0, -1).map((_, i) => (
          <span key={i} aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, left: `${((i + 1) / niveles.length) * 100}%`, width: 2, background: 'var(--cp-cream)' }} />
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${niveles.length}, 1fr)`, gap: 4, textAlign: 'right' }}>
        {niveles.map((n, i) => (
          <div key={n.nombre} data-testid={`bandera-${n.nombre.toLowerCase()}`} data-alcanzado={n.alcanzado ? 'si' : 'no'} style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 1, opacity: n.alcanzado ? 1 : 0.55 }}>
            <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1, filter: n.alcanzado ? 'none' : 'grayscale(1)' }}>{n.alcanzado ? '🚩' : '⚑'}</span>
            <span style={{ fontWeight: 800, fontSize: 12, color: n.alcanzado ? COLOR_NIVEL[i % COLOR_NIVEL.length] : 'var(--cp-soft)', textTransform: 'uppercase' }}>
              {n.nombre}{n.alcanzado ? ' ✓' : ''}
            </span>
            {n.ventaMinima != null && <span style={{ fontSize: 11, color: 'var(--cp-soft)' }}>desde {soles(n.ventaMinima)}</span>}
            {n.bono != null && <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--cp-navy)' }}>bono {soles(n.bono)}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Banderas de un día ya cerrado (tabla del seguimiento): una por nivel, encendidas hasta el nivel alcanzado. */
export function BanderasDia({ niveles, nivel }: { niveles: string[]; nivel: string | null }) {
  const hasta = nivel ? niveles.indexOf(nivel) : -1;
  return (
    <span aria-label={nivel ? `Llegó a ${nivel}` : 'No llegó a ningún nivel'} style={{ display: 'inline-flex', gap: 2, fontSize: 16 }}>
      {niveles.map((n, i) => (
        <span key={n} title={n} aria-hidden="true" style={{ filter: i <= hasta ? 'none' : 'grayscale(1)', opacity: i <= hasta ? 1 : 0.4 }}>{i <= hasta ? '🚩' : '⚑'}</span>
      ))}
    </span>
  );
}

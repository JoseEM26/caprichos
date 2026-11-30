import type { CSSProperties } from 'react';
import type { Comanda } from './cocinaTipos';

/** Cifras de la pantalla: cuántas comandas están en cocina, cuántas van atrasadas y el promedio de espera. */
export function ResumenCocina({ comandas, umbralNaranjaMin = 35 }: { comandas: Comanda[]; umbralNaranjaMin?: number }) {
  const enCocina = comandas.filter((c) => !c.despejada);
  const atrasadas = enCocina.filter((c) => (c.minutos ?? 0) >= umbralNaranjaMin).length;
  const promedio = enCocina.length ? Math.round(enCocina.reduce((s, c) => s + (c.minutos ?? 0), 0) / enCocina.length) : 0;

  // Por preparar: unidades que faltan (cantidad − listas) de cada producto en comandas no despejadas
  const faltan = new Map<string, number>();
  for (const c of enCocina) {
    for (const l of c.lineas ?? []) {
      if (!l.nombre) continue;
      const resta = (l.cantidad ?? 0) - (l.listas ?? 0);
      if (resta > 0) faltan.set(l.nombre, (faltan.get(l.nombre) ?? 0) + resta);
    }
  }
  const porPreparar = [...faltan.entries()].sort((a, b) => b[1] - a[1]);

  const cifra = (etiqueta: string, valor: number | string, rojo = false) => (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: '96px' }}>
      <span style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase', color: 'var(--cp-soft)' }}>
        {etiqueta}
      </span>
      <span style={{ fontSize: '26px', fontWeight: 900, lineHeight: 1.1, color: rojo ? 'var(--cp-rust)' : 'var(--cp-navy)' }}>{valor}</span>
    </div>
  );

  const estiloFranja: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    padding: '10px 14px',
    borderRadius: '12px',
    border: '1px solid var(--cp-line)',
    background: 'var(--cp-white)',
    color: 'var(--cp-navy)',
    fontFamily: 'Montserrat, system-ui, sans-serif',
    boxSizing: 'border-box',
    width: '100%',
  };

  return (
    <div data-testid="resumen-cocina" style={estiloFranja}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px 28px', alignItems: 'flex-end' }}>
        {cifra('En cocina', enCocina.length)}
        {cifra('Atrasadas', atrasadas, atrasadas > 0)}
        {cifra('Promedio', `${promedio} min`)}
      </div>

      <div data-testid="por-preparar" style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
        <span style={{ fontSize: '12px', fontWeight: 800, flexShrink: 0 }}>Por preparar</span>
        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', whiteSpace: 'nowrap', minWidth: 0, paddingBottom: '2px' }}>
          {porPreparar.length === 0 && <span style={{ fontSize: '12px', color: 'var(--cp-soft)' }}>Nada pendiente</span>}
          {porPreparar.map(([nombre, n]) => (
            <span
              key={nombre}
              style={{
                display: 'inline-block',
                padding: '3px 10px',
                borderRadius: '999px',
                border: '1.5px solid var(--cp-navy)',
                background: 'var(--cp-cream)',
                fontSize: '12px',
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              {n}× {nombre}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

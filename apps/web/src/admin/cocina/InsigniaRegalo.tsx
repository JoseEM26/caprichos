import type { CSSProperties } from 'react';

/** Color propio de los regalos en cocina y despacho: dorado, distinto del morado de combo y del naranja de para llevar. */
export const COLOR_REGALO = { fondo: '#FFF3C4', borde: '#D99E39', texto: 'var(--cp-navy, #0B2C3E)' };

/** Cada línea regalada se marca para que nadie la cobre ni la omita al despachar. */
export function InsigniaRegalo({ estilo }: { estilo?: CSSProperties }) {
  return (
    <div
      data-testid="insignia-regalo"
      style={{
        display: 'inline-block',
        fontSize: 13,
        fontWeight: 900,
        letterSpacing: 0.3,
        color: COLOR_REGALO.texto,
        background: COLOR_REGALO.fondo,
        border: `2px solid ${COLOR_REGALO.borde}`,
        borderRadius: 6,
        padding: '0 8px',
        margin: '2px 0',
        ...estilo,
      }}
    >
      🎁 REGALO
    </div>
  );
}

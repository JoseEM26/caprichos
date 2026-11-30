import type { CSSProperties } from 'react';

/** Color propio de los combos en cocina, despacho y pantallas: no se confunde con «para llevar» (naranja) ni con avisos. */
export const COLOR_COMBO = { fondo: '#EFE8F7', borde: '#6B4E9B', texto: '#4A3270' };

/** Cada línea de un combo se marca con su nombre, para que nadie despache a la mesa equivocada ni arme mal el combo. */
export function InsigniaCombo({ nombre, estilo }: { nombre: string; estilo?: CSSProperties }) {
  return (
    <div
      data-testid="insignia-combo"
      style={{
        display: 'inline-block',
        fontSize: 13,
        fontWeight: 900,
        letterSpacing: 0.3,
        color: COLOR_COMBO.texto,
        background: COLOR_COMBO.fondo,
        border: `2px solid ${COLOR_COMBO.borde}`,
        borderRadius: 6,
        padding: '0 8px',
        margin: '2px 0',
        textTransform: 'uppercase',
        ...estilo,
      }}
    >
      🎁 Combo · {nombre}
    </div>
  );
}

/** Nombre del combo de una línea de comanda (el servidor lo manda como combo_nombre o combo). */
export const comboDeLinea = (l: { combo?: string | null; combo_nombre?: string | null }): string | null =>
  (l.combo_nombre || l.combo || '').trim() || null;

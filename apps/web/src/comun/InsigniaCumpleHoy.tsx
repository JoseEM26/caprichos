import { Insignia } from './Insignia';

/**
 * Marca de cumpleaños de un cliente (solo para quien da cortesías). `visible`: cumple hoy; `enDias` (1 a 7): cumple pronto.
 * Sin ninguno de los dos no pinta nada.
 */
export function InsigniaCumpleHoy({ visible, enDias, id }: { visible?: boolean; enDias?: number; id?: string }) {
  if (!visible && !enDias) return null;
  const testid = id ? `cumple-${id}` : undefined;
  if (visible) {
    return (
      <Insignia variante="acento" data-testid={testid} title="Cumple años hoy: puedes ofrecerle una cortesía">
        Cumple hoy <span aria-hidden="true">🎂</span>
      </Insignia>
    );
  }
  return (
    <Insignia variante="neutro" data-testid={testid} title="Su cumpleaños se acerca: la cortesía vale solo el día">
      {enDias === 1 ? 'Cumple mañana' : `Cumple en ${enDias} días`} <span aria-hidden="true">🎂</span>
    </Insignia>
  );
}

/** Franja dorada arriba del pedido de quien cumple años HOY: se ve de lejos en Caja. */
export function FranjaCumpleHoy({ visible, id }: { visible?: boolean; id?: string }) {
  if (!visible) return null;
  return (
    <div
      role="note"
      data-testid={id ? `franja-cumple-${id}` : undefined}
      style={{
        background: '#FFF3C4', border: '1.5px solid #D99E39', borderRadius: 10, padding: '8px 12px', margin: '0 0 8px',
        fontSize: 14, fontWeight: 800, color: '#0B2C3E', display: 'flex', gap: 8, alignItems: 'center',
      }}
    >
      <span aria-hidden="true">🎂</span>
      <span>Cumple años hoy: ofrécele de cortesía un frappe 16 oz + 1 dona o galleta</span>
    </div>
  );
}

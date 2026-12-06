import { Insignia } from './Insignia';

/** Marca «Cumple hoy» de un cliente (solo para quien da cortesías). Sin `visible` no pinta nada. */
export function InsigniaCumpleHoy({ visible, id }: { visible?: boolean; id?: string }) {
  if (!visible) return null;
  return (
    <Insignia variante="acento" data-testid={id ? `cumple-${id}` : undefined} title="Cumple años hoy: puedes ofrecerle una cortesía">
      Cumple hoy <span aria-hidden="true">🎂</span>
    </Insignia>
  );
}

interface FotoRegaloProps {
  /** Foto del producto regalado; sin ella se dibuja su inicial sobre dorado. */
  url?: string | null;
  nombre: string;
  /** Lado en px (cuadrado). Con `llenar`, ocupa todo el ancho en proporción 4:3. */
  tamano?: number;
  llenar?: boolean;
  radio?: number;
}

/** Miniatura del regalo: la foto del producto o su inicial en dorado (nunca queda un hueco). */
export function FotoRegalo({ url, nombre, tamano = 56, llenar = false, radio = 10 }: FotoRegaloProps) {
  const dimension = llenar ? { width: '100%', height: 'auto', aspectRatio: '4 / 3' } : { width: tamano, height: tamano };
  if (url) {
    return (
      <img
        src={url}
        alt=""
        loading="lazy"
        data-testid="foto-regalo"
        style={{ ...dimension, borderRadius: radio, objectFit: 'cover', display: 'block', flex: 'none' }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      data-testid="foto-regalo-inicial"
      style={{
        ...dimension,
        borderRadius: radio,
        background: 'var(--cp-gold)',
        color: 'var(--cp-navy)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flex: 'none',
        fontFamily: 'Montserrat, sans-serif',
        fontWeight: 800,
        fontSize: llenar ? 40 : Math.round(tamano * 0.42),
      }}
    >
      {nombre.trim()[0]?.toUpperCase() ?? 'R'}
    </span>
  );
}

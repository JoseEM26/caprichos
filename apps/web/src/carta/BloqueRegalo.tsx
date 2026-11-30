import type { RegaloCumplido } from './regaloPromo';

interface BloqueRegaloProps {
  /** Promo REGALO que cumple el carrito (null = no cumple: no se muestra nada). */
  regalo: RegaloCumplido | null;
  /** Producto de regalo elegido (por defecto, el primero). */
  elegidoId: string | null;
  onElegir: (productoId: string) => void;
}

/**
 * Bloque «🎁 Tu regalo» del checkout. Con un solo regalo lo dice; con varios, el cliente escoge uno con radio.
 */
export function BloqueRegalo({ regalo, elegidoId, onElegir }: BloqueRegaloProps) {
  if (!regalo) return null;
  const { oferta, productos } = regalo;
  const varios = productos.length > 1;
  return (
    <section
      data-testid="bloque-regalo"
      aria-labelledby="titulo-tu-regalo"
      style={{
        backgroundColor: 'var(--cp-sand)',
        border: '1.5px solid var(--cp-orange)',
        borderRadius: '14px',
        padding: '12px 14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        fontFamily: 'Montserrat, sans-serif',
        color: 'var(--cp-navy)',
      }}
    >
      <h3 id="titulo-tu-regalo" style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>
        🎁 Tu regalo
      </h3>
      <div style={{ fontSize: '13px', fontWeight: 600 }}>{oferta.nombre}: {varios ? 'elige el tuyo' : `te regalamos ${productos[0]?.nombre ?? ''}`}</div>
      {varios && (
        <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <legend style={{ fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Elige un regalo</legend>
          {/* Con una categoría entera puede haber muchos: la lista tiene alto máximo y se desplaza */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '240px', overflowY: 'auto' }}>
            {productos.map((p) => (
              <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', minHeight: '40px', fontSize: '14px', fontWeight: 600 }}>
                <input
                  type="radio"
                  name="regalo-elegido"
                  value={p.id}
                  checked={(elegidoId ?? productos[0]?.id) === p.id}
                  onChange={() => onElegir(p.id)}
                />
                {p.nombre}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </section>
  );
}

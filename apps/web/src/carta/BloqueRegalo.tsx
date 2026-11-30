import type { CategoriaCarta } from './tipos';
import type { RegaloCumplido } from './regaloPromo';
import { productoDeCarta, tamanoDeRegalo, textoPresentacionRegalo } from './regaloPromo';
import { FotoRegalo } from './FotoRegalo';

interface BloqueRegaloProps {
  /** Promo REGALO que cumple el carrito (null = no cumple: no se muestra nada). */
  regalo: RegaloCumplido | null;
  /** Producto de regalo elegido (por defecto, el primero). */
  elegidoId: string | null;
  onElegir: (productoId: string) => void;
  /** Categorías de la carta: de ahí salen la foto y la presentación de cada regalo. */
  categorias?: CategoriaCarta[];
}

/**
 * Bloque «🎁 Tu regalo» del checkout (promo que no es independiente). Con un solo regalo lo dice y lo muestra;
 * con varios, el cliente escoge uno en tarjetas con foto (radio por dentro, para teclado y lector de pantalla).
 */
export function BloqueRegalo({ regalo, elegidoId, onElegir, categorias = [] }: BloqueRegaloProps) {
  if (!regalo) return null;
  const { oferta, productos } = regalo;
  const varios = productos.length > 1;
  const elegido = elegidoId ?? productos[0]?.id;
  const productosCarta = productos.flatMap((p) => {
    const hallado = productoDeCarta(categorias, p.id);
    return hallado ? [hallado.producto] : [];
  });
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
      <div style={{ fontSize: '12px', lineHeight: '17px', color: 'var(--cp-soft)' }}>{textoPresentacionRegalo(productosCarta, oferta)}</div>

      {!varios && productos[0] && (
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', background: 'var(--cp-white)', borderRadius: '12px', padding: '8px' }}>
          <FotoRegalo url={productosCarta[0]?.fotoUrl} nombre={productos[0].nombre} tamano={56} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
            <span style={{ fontWeight: 800, fontSize: '14px' }}>{productos[0].nombre}</span>
            {productosCarta[0] && tamanoDeRegalo(productosCarta[0], oferta) && (
              <span style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>Incluye: {tamanoDeRegalo(productosCarta[0], oferta)?.nombre}</span>
            )}
            <span style={{ fontWeight: 800, fontSize: '12px', color: 'var(--cp-rust)' }}>Gratis</span>
          </div>
        </div>
      )}

      {varios && (
        <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <legend style={{ fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>Elige un regalo</legend>
          {/* Con una categoría entera puede haber muchos: la rejilla tiene alto máximo y se desplaza */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: '8px', maxHeight: '240px', overflowY: 'auto', padding: '2px' }}>
            {productos.map((p) => {
              const hallado = productoDeCarta(categorias, p.id);
              const marcado = elegido === p.id;
              const presentacion = hallado ? tamanoDeRegalo(hallado.producto, oferta) : null;
              return (
                <label
                  key={p.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    padding: '6px',
                    minHeight: '44px',
                    borderRadius: '12px',
                    border: `2px solid ${marcado ? 'var(--cp-orange)' : 'var(--cp-line)'}`,
                    background: 'var(--cp-white)',
                    cursor: 'pointer',
                    color: 'var(--cp-navy)',
                  }}
                >
                  <FotoRegalo url={hallado?.producto.fotoUrl} nombre={p.nombre} llenar radio={8} />
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 700, lineHeight: '17px' }}>
                    <input
                      type="radio"
                      name="regalo-elegido"
                      value={p.id}
                      aria-label={p.nombre}
                      checked={marcado}
                      onChange={() => onElegir(p.id)}
                      style={{ width: '18px', height: '18px', flex: 'none', accentColor: 'var(--cp-orange)' }}
                    />
                    <span>{p.nombre}</span>
                  </span>
                  {presentacion && <span style={{ fontSize: '11px', color: 'var(--cp-soft)' }}>Incluye: {presentacion.nombre}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
    </section>
  );
}

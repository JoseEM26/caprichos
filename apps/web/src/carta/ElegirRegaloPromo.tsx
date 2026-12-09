import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CategoriaCarta, ProductoCarta } from './tipos';
import { VentanaProductoCarta } from './VentanaProductoCarta';
import { FotoRegalo } from './FotoRegalo';
import { CATEGORIAS_BEBIDA, productoDeCarta, tamanoDeRegalo, textoPresentacionRegalo, textoQueElige, type OfertaCarta } from './regaloPromo';
import { useDialogoAccesible } from '../comun/useDialogoAccesible';

interface ElegirRegaloPromoProps {
  /** Promo REGALO independiente cuyo regalo se elige. */
  oferta: OfertaCarta;
  categorias: CategoriaCarta[];
  /** Se cierra sin agregar el regalo, o ya se agregó. */
  onCerrar: () => void;
  /** Paquete al que pertenece el regalo (cada paquete tiene el suyo). */
  paqueteId?: string;
  /** El cliente cerró el paso sin elegir regalo (con «Agregar regalo» no se llama). */
  alCancelar?: () => void;
}

interface OpcionRegalo {
  id: string;
  nombre: string;
  producto: ProductoCarta | null;
  categoria: string;
}

/**
 * Paso «Elige tu regalo» de una promo independiente. Dice qué es libre, muestra cada regalo con su foto,
 * agrupado por categoría cuando hay más de una, y deja elegir uno antes de abrir su ventana (precio 0, tamaño fijo).
 * Con un solo regalo abre directo su ventana. Todo va en un portal a body: la tarjeta de la carta tiene transform.
 */
export function ElegirRegaloPromo({ oferta, categorias, onCerrar: onCerrarPaso, paqueteId, alCancelar }: ElegirRegaloPromoProps) {
  // Cerrar sin haber agregado el regalo cancela el paquete; el regalo agregado cierra por onAgregado
  const onCerrar = () => {
    alCancelar?.();
    onCerrarPaso();
  };
  const regalos = oferta.regaloProductos ?? [];
  const [elegidoId, setElegidoId] = useState<string | null>(() => (regalos.length === 1 ? String(regalos[0].id) : null));
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const dialogoRef = useRef<HTMLDivElement>(null);
  const alTeclear = useDialogoAccesible(dialogoRef, onCerrar);
  const cantidad = Number(oferta.regaloCantidad) || 1;

  const encontrado = useMemo(() => (elegidoId ? productoDeCarta(categorias, elegidoId) : null), [categorias, elegidoId]);

  if (elegidoId && encontrado) {
    const esBebida = CATEGORIAS_BEBIDA.includes(encontrado.categoria.toUpperCase());
    return createPortal(
      <VentanaProductoCarta
        producto={encontrado.producto}
        esBebida={esBebida}
        // Con varios regalos, cancelar la ventana vuelve a la lista; con uno, cierra el paso
        onCerrar={() => (regalos.length > 1 ? setElegidoId(null) : onCerrar())}
        onAgregado={onCerrarPaso}
        modoRegalo={{ ofertaId: String(oferta.id), nombre: oferta.nombre, cantidad, tamanoValorId: oferta.regaloTamanoValorId ?? null, tamanoLibre: oferta.regaloTamanoLibre === true, ...(paqueteId ? { paqueteId } : {}) }}
      />,
      document.body,
    );
  }

  if (elegidoId && !encontrado) {
    return createPortal(
      <>
        <div onClick={onCerrar} style={{ position: 'fixed', inset: 0, zIndex: 30, background: 'rgba(11,44,62,0.55)' }} />
        <div role="dialog" aria-modal="true" aria-label="Regalo no disponible" style={dialogoEstilo}>
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12, color: 'var(--cp-navy)' }}>
            <div style={{ fontWeight: 800, fontSize: 16 }}>Este regalo no está disponible ahora</div>
            <button type="button" onClick={onCerrar} style={botonSecundario}>Cerrar</button>
          </div>
        </div>
      </>,
      document.body,
    );
  }

  // Cada regalo con su producto (foto, tamaños) y su categoría; agrupados en el orden de la oferta
  const opciones: OpcionRegalo[] = regalos.map((r) => {
    const hallado = productoDeCarta(categorias, String(r.id));
    return { id: String(r.id), nombre: r.nombre, producto: hallado?.producto ?? null, categoria: hallado?.categoria ?? '' };
  });
  const grupos = new Map<string, OpcionRegalo[]>();
  for (const op of opciones) grupos.set(op.categoria, [...(grupos.get(op.categoria) ?? []), op]);
  const productosRegalo = opciones.flatMap((op) => (op.producto ? [op.producto] : []));
  const elegida = opciones.find((op) => op.id === seleccion) ?? null;

  return createPortal(
    <>
      <div onClick={onCerrar} style={{ position: 'fixed', inset: 0, zIndex: 30, background: 'rgba(11,44,62,0.55)' }} />
      <div role="dialog" aria-modal="true" aria-label="Elige tu regalo" ref={dialogoRef} onKeyDown={alTeclear} style={dialogoEstilo}>
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12, overflowY: 'auto', color: 'var(--cp-navy)' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 18 }}>🎁 Elige tu regalo</div>
            <div style={{ fontSize: 12, color: 'var(--cp-soft)', marginTop: 2 }}>De la promo «{oferta.nombre}»</div>
          </div>

          <nav aria-label="Pasos del regalo" data-testid="pasos-regalo" className="ca-pasos">
            <span className="ca-pchip" data-hecho="no" aria-current="step">{`1 Elige tu regalo ${elegida ? '✓' : '·'}`}</span>
            <span className="ca-pchip" data-hecho="opc">2 Personaliza y agrega</span>
          </nav>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, lineHeight: '18px' }}>
            <div style={{ fontWeight: 800 }}>{textoQueElige(oferta, categorias)}</div>
            <div style={{ color: 'var(--cp-soft)' }}>{textoPresentacionRegalo(productosRegalo, oferta)}</div>
          </div>

          {[...grupos.entries()].map(([categoria, items]) => (
            <div key={categoria || 'sin-categoria'}>
              {grupos.size > 1 && (
                <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: '0.06em', color: 'var(--cp-soft)', margin: '2px 0 8px' }}>
                  {categoria ? categoria.toUpperCase() : 'OTROS'}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 10 }}>
                {items.map((op) => {
                  const on = seleccion === op.id;
                  const presentacion = op.producto ? tamanoDeRegalo(op.producto, oferta) : null;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      aria-pressed={on}
                      aria-label={op.nombre}
                      onClick={() => setSeleccion(op.id)}
                      style={{
                        position: 'relative',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                        padding: 8,
                        minHeight: 44,
                        borderRadius: 14,
                        border: `2px solid ${on ? 'var(--cp-orange)' : 'var(--cp-line)'}`,
                        background: 'var(--cp-white)',
                        color: 'var(--cp-navy)',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      {on && (
                        <span
                          aria-hidden="true"
                          style={{ position: 'absolute', top: 12, right: 12, width: 26, height: 26, borderRadius: 13, background: 'var(--cp-orange)', color: 'var(--cp-navy)', fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                          ✓
                        </span>
                      )}
                      <FotoRegalo url={op.producto?.fotoUrl} nombre={op.nombre} llenar radio={10} />
                      <span style={{ fontWeight: 800, fontSize: 14, lineHeight: '18px' }}>{op.nombre}</span>
                      {op.categoria && (
                        <span style={{ alignSelf: 'flex-start', fontSize: 10, fontWeight: 700, background: 'var(--cp-sand)', borderRadius: 9999, padding: '1px 8px' }}>{op.categoria}</span>
                      )}
                      <span style={{ fontWeight: 800, fontSize: 13, color: 'var(--cp-rust)' }}>Regalo · S/ 0.00</span>
                      {presentacion && <span style={{ fontSize: 11, color: 'var(--cp-soft)' }}>Incluye: {presentacion.nombre}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <button
            type="button"
            disabled={!elegida}
            onClick={() => elegida && setElegidoId(elegida.id)}
            style={{ minHeight: 48, borderRadius: 12, border: 0, background: elegida ? 'var(--cp-orange)' : 'var(--cp-line)', color: elegida ? 'var(--cp-navy)' : 'var(--cp-soft)', fontWeight: 800, fontSize: 14, cursor: elegida ? 'pointer' : 'not-allowed' }}
          >
            Elegir este regalo
          </button>
          <button type="button" onClick={onCerrar} style={botonSecundario}>{alCancelar ? 'Cancelar la promo' : 'Ahora no'}</button>
        </div>
      </div>
    </>,
    document.body,
  );
}

const dialogoEstilo = {
  position: 'fixed',
  zIndex: 40,
  left: '50%',
  top: '50%',
  transform: 'translate(-50%, -50%)',
  width: 'min(560px, calc(100% - 24px))',
  maxHeight: 'calc(100% - 24px)',
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
  background: 'var(--cp-cream)',
  borderRadius: 20,
  boxShadow: '0 20px 50px rgba(11,44,62,0.4)',
} as const;

const botonSecundario = {
  minHeight: 44,
  borderRadius: 12,
  border: '1.5px solid var(--cp-navy)',
  background: 'var(--cp-white)',
  color: 'var(--cp-navy)',
  fontWeight: 800,
  fontSize: 13,
  cursor: 'pointer',
} as const;

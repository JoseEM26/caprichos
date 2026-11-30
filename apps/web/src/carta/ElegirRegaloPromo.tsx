import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CategoriaCarta, ProductoCarta } from './tipos';
import { VentanaProductoCarta } from './VentanaProductoCarta';
import type { OfertaCarta } from './regaloPromo';
import { Miniatura } from '../comun/Miniatura';
import { useDialogoAccesible } from '../comun/useDialogoAccesible';

interface ElegirRegaloPromoProps {
  /** Promo REGALO independiente cuyo regalo se elige. */
  oferta: OfertaCarta;
  categorias: CategoriaCarta[];
  /** Se cierra sin agregar el regalo, o ya se agregó. */
  onCerrar: () => void;
}

/** Misma lista que RaizCarta y TarjetaOferta: las bebidas piden el nombre de quien la toma. */
const CATEGORIAS_BEBIDA = ['FRAPPES', 'ICED', 'FROZEN', 'CALIENTES'];

function buscarProducto(categorias: CategoriaCarta[], productoId: string): { producto: ProductoCarta; categoria: string } | null {
  for (const c of categorias) {
    const producto = (c.productos ?? []).find((p) => String(p.id) === String(productoId));
    if (producto) return { producto, categoria: c.nombre ?? '' };
  }
  return null;
}

/**
 * Paso «Elige tu regalo» de una promo independiente. Con varios regalos muestra la lista (foto y nombre);
 * con uno abre directo su ventana. La ventana es la del producto en modo regalo (precio 0, tamaño fijo).
 * Todo va en un portal a body: la tarjeta de la carta tiene transform al pasar el mouse.
 */
export function ElegirRegaloPromo({ oferta, categorias, onCerrar }: ElegirRegaloPromoProps) {
  const regalos = oferta.regaloProductos ?? [];
  const [elegidoId, setElegidoId] = useState<string | null>(() => (regalos.length === 1 ? String(regalos[0].id) : null));
  const dialogoRef = useRef<HTMLDivElement>(null);
  const alTeclear = useDialogoAccesible(dialogoRef, onCerrar);
  const cantidad = Number(oferta.regaloCantidad) || 1;

  const encontrado = useMemo(() => (elegidoId ? buscarProducto(categorias, elegidoId) : null), [categorias, elegidoId]);

  if (elegidoId && encontrado) {
    const esBebida = CATEGORIAS_BEBIDA.includes(encontrado.categoria.toUpperCase());
    return createPortal(
      <VentanaProductoCarta
        producto={encontrado.producto}
        esBebida={esBebida}
        // Con varios regalos, cancelar la ventana vuelve a la lista; con uno, cierra el paso
        onCerrar={() => (regalos.length > 1 ? setElegidoId(null) : onCerrar())}
        onAgregado={onCerrar}
        modoRegalo={{ ofertaId: String(oferta.id), nombre: oferta.nombre, cantidad }}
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

  return createPortal(
    <>
      <div onClick={onCerrar} style={{ position: 'fixed', inset: 0, zIndex: 30, background: 'rgba(11,44,62,0.55)' }} />
      <div role="dialog" aria-modal="true" aria-label="Elige tu regalo" ref={dialogoRef} onKeyDown={alTeclear} style={dialogoEstilo}>
        <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', color: 'var(--cp-navy)' }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>🎁 Elige tu regalo</div>
          <div style={{ fontSize: 13, color: 'var(--cp-soft)' }}>Te lo regalamos con «{oferta.nombre}». Después eliges sus detalles.</div>
          {regalos.map((r) => {
            const prod = buscarProducto(categorias, String(r.id))?.producto;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setElegidoId(String(r.id))}
                style={{ minHeight: 56, display: 'flex', alignItems: 'center', gap: 12, padding: '6px 12px', borderRadius: 14, border: '1.5px solid var(--cp-line)', background: 'var(--cp-white)', color: 'var(--cp-navy)', textAlign: 'left', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}
              >
                {prod?.fotoUrl ? (
                  <Miniatura url={prod.fotoUrl} tamano={44} />
                ) : (
                  <span aria-hidden="true" style={{ width: 44, height: 44, borderRadius: 8, background: 'var(--cp-sand)', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>
                    {r.nombre.trim()[0]?.toUpperCase() ?? 'R'}
                  </span>
                )}
                <span>{r.nombre}</span>
              </button>
            );
          })}
          <button type="button" onClick={onCerrar} style={botonSecundario}>Cancelar</button>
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
  width: 'min(420px, calc(100% - 24px))',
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

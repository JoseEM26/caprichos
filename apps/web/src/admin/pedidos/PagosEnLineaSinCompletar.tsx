import { useEffect, useState } from 'react';
import { pedidosApi, type Pedido } from './pedidosApi';

/** Situación de un pago en línea que el cliente no completó. Solo lectura: no hay cobrar, cambiar medio, revertir ni pasar a cocina. */
export function situacionSinCompletar(p: Pedido): string {
  return String(p.estado || '').toUpperCase() === 'ANULADO' ? 'Venció sin pagar' : 'Esperando pago';
}

/** Qué pasó y qué hacer, en palabras simples, según la situación. */
export function queParo(p: Pedido): string {
  return String(p.estado || '').toUpperCase() === 'ANULADO'
    ? 'No pagó a tiempo y el sistema lo anuló solo. Nunca llegó a cocina ni a Caja. Si el cliente dice que sí pagó, revisa Pagos en línea.'
    : 'El cliente aún puede pagar. Si no paga a tiempo, se anula solo. No pasa a cocina hasta que pague.';
}

const hace = (iso?: string | null): string => {
  if (!iso) return '';
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} d`;
};

// Azul grisáceo = informativo (venció); ámbar = todavía puede pagar. Ninguno es rojo: no es una urgencia.
const COLOR = {
  vencio: { fondo: '#EEF3F7', borde: '#5B7C99', texto: '#3E5C78', icono: 'ℹ️' },
  espera: { fondo: '#FFF6E0', borde: '#C99A2E', texto: '#7A5B10', icono: '⏳' },
};

/** Auditoría de «Tarjeta / Yape en línea» que nunca se pagaron (el servidor los separa de Caja por defecto). */
export function PagosEnLineaSinCompletar({ busqueda = '', alAbrir }: { busqueda?: string; alAbrir?: (pedido: Pedido) => void }) {
  const [items, setItems] = useState<Pedido[] | null>(null);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    let vivo = true;
    pedidosApi
      .listar({ abandonadosEnLinea: true, limite: 100 })
      .then((r) => {
        if (vivo) setItems(r.items ?? []);
      })
      .catch((e: any) => {
        if (vivo) setError(e?.message || 'No se pudieron cargar los pagos en línea sin completar');
      });
    return () => {
      vivo = false;
    };
  }, []);

  if (error) return <div className="cj2-vacio" role="alert">{error}</div>;
  if (items === null) return <div className="cj2-vacio">Cargando…</div>;
  if (items.length === 0) return <div className="cj2-vacio">No hay pagos en línea sin completar.</div>;
  // Lo escrito en el buscador de Caja también filtra aquí (código o nombre del cliente)
  const q = busqueda.trim().toLowerCase();
  const visibles = q ? items.filter((p) => `${p.codigo} ${p.cliente_nombre ?? ''}`.toLowerCase().includes(q)) : items;
  if (visibles.length === 0) return <div className="cj2-vacio">Ningún pago en línea sin completar coincide con «{busqueda.trim()}».</div>;

  return (
    <section aria-label="Pagos en línea sin completar" className="cj2-lista" data-testid="pagos-en-linea-sin-completar">
      <p className="cj2-vacio">
        Pedidos de tarjeta o Yape en línea que el cliente no terminó de pagar. Solo para saber qué pasó: no pasan a cocina ni se cobran desde aquí.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {visibles.map((p) => {
          const vencio = String(p.estado || '').toUpperCase() === 'ANULADO';
          const c = vencio ? COLOR.vencio : COLOR.espera;
          return (
            <article
              key={String(p.id)}
              data-testid="pago-sin-completar"
              style={{ background: c.fondo, borderLeft: `6px solid ${c.borde}`, borderRadius: 10, padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                <b>{p.codigo} · {p.cliente_nombre || 'Sin nombre'}</b>
                <span style={{ fontWeight: 800, color: c.texto }}>{c.icono} {situacionSinCompletar(p)}</span>
              </div>
              <div style={{ fontSize: 13 }}>
                S/ {Number(p.total ?? 0).toFixed(2)} · {String(p.modalidad || '').toLowerCase()} · {hace(p.creado_en)}
                {p.creado_en ? ` (${new Date(p.creado_en).toLocaleString('es-PE', { timeZone: 'America/Lima', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })})` : ''}
              </div>
              <div style={{ fontSize: 13, color: c.texto }}>{queParo(p)}</div>
              {alAbrir && (
                <button
                  type="button"
                  onClick={() => alAbrir(p)}
                  aria-label={`Ver detalle de ${p.codigo}`}
                  style={{ alignSelf: 'flex-start', minHeight: 44, padding: '0 14px', borderRadius: 10, border: `1.5px solid ${c.borde}`, background: '#fff', color: c.texto, fontWeight: 800, cursor: 'pointer' }}
                >
                  Ver detalle
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

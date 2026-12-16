import { useState } from 'react';
import { cargarPreferenciasCliente, type PreferenciasCliente as Datos } from './clienteCuenta';

interface ProductoElegible {
  id: string | number;
  nombre: string;
}

interface Props {
  partyId: string;
  /** Productos de la carta: «Más pedidos» solo ofrece los que siguen en ella */
  productos: ProductoElegible[];
  /** Abre la ventana de opciones del producto (igual que «Suele pedir») */
  onElegirProducto: (producto: any) => void;
}

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
const soles = (n: number) => `S/ ${n.toFixed(2)}`;

/** Botón «Preferencias» plegado por defecto: al abrirlo pide y muestra lo que más compra el cliente. */
export function PreferenciasCliente({ partyId, productos, onElegirProducto }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [datos, setDatos] = useState<Datos | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(false);

  const alternar = () => {
    const abrir = !abierto;
    setAbierto(abrir);
    if (!abrir || datos || cargando) return;
    setCargando(true);
    setError(false);
    cargarPreferenciasCliente(partyId)
      .then(setDatos)
      .catch(() => setError(true))
      .finally(() => setCargando(false));
  };

  const sinHistorial = datos && !datos.masPedidos.length && !datos.ultimosPedidos.length;
  const seccion = { fontSize: '12px', fontWeight: 800, color: 'var(--cp-soft)', margin: '8px 0 4px' } as const;

  return (
    <div>
      <button
        type="button"
        onClick={alternar}
        aria-expanded={abierto}
        aria-controls="panel-preferencias-cliente"
        style={{ minHeight: '44px', padding: '0 14px', borderRadius: '999px', border: '1.5px solid var(--cp-line)', background: 'var(--cp-white)', color: 'var(--cp-navy)', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
      >
        Preferencias {abierto ? '▴' : '▾'}
      </button>
      {abierto && (
        <div
          id="panel-preferencias-cliente"
          data-testid="panel-preferencias"
          style={{ marginTop: '6px', padding: '10px 12px', borderRadius: '12px', border: '1.5px solid var(--cp-line)', background: 'var(--cp-white)', fontSize: '13px', color: 'var(--cp-navy)' }}
        >
          {cargando && <div style={{ color: 'var(--cp-soft)' }}>Cargando…</div>}
          {error && <div role="alert" style={{ color: 'var(--cp-rust)', fontWeight: 700 }}>No se pudieron cargar las preferencias.</div>}
          {sinHistorial && <div style={{ color: 'var(--cp-soft)' }}>Aún no tiene compras.</div>}
          {datos && !sinHistorial && (
            <>
              {datos.ultimaCompra && (
                <div>
                  <strong>Última compra:</strong> {fechaCorta(datos.ultimaCompra)}
                </div>
              )}
              {datos.masPedidos.length > 0 && (
                <>
                  <div style={seccion}>Más pedidos (últimos 90 días)</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {datos.masPedidos.map((m) => {
                      const producto = productos.find((p) => String(p.id) === m.productoId);
                      const texto = `${m.nombre} (${m.veces})`;
                      return producto ? (
                        <button
                          key={m.productoId}
                          type="button"
                          onClick={() => onElegirProducto(producto)}
                          aria-label={`Agregar ${m.nombre}, lo ha pedido ${m.veces} ${m.veces === 1 ? 'vez' : 'veces'}`}
                          style={{ minHeight: '44px', padding: '0 12px', borderRadius: '999px', border: '1.5px solid var(--cp-orange)', background: 'var(--cp-white)', color: 'var(--cp-navy)', fontWeight: 700, fontSize: '13px', cursor: 'pointer' }}
                        >
                          + {texto}
                        </button>
                      ) : (
                        <span key={m.productoId} style={{ padding: '10px 4px', color: 'var(--cp-soft)' }}>
                          {texto}
                        </span>
                      );
                    })}
                  </div>
                </>
              )}
              {datos.ultimosPedidos.length > 0 && (
                <>
                  <div style={seccion}>Últimos pedidos</div>
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: '4px' }}>
                    {datos.ultimosPedidos.map((p) => (
                      <li key={p.id}>
                        <strong>{fechaCorta(p.fecha)}</strong> · {soles(p.total)}
                        {p.resumen && <span style={{ color: 'var(--cp-soft)' }}> · {p.resumen}</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

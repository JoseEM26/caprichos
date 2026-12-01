import { useEffect, useRef } from 'react';
import type { EstadoMesaVivo, LineaVivo, MesaVivo, TipoProducto } from './salonVivoApi';

const ICONO: Record<TipoProducto, string> = {
  FRAPPE: '🥤', ICED: '🥤', FROZEN: '🥤', BEBIDA: '🥤', CALIENTE: '☕', WAFFLE: '🧇', PANQUEQUE: '🥞', DONA: '🍩', SALADO: '🥪', POSTRE: '🍰', COMBO: '🧺', OTRO: '🍽️',
};
const ESTADO: Record<EstadoMesaVivo, string> = { LIBRE: 'Libre', ESPERANDO: 'Esperando su pedido', COMIENDO: 'Comiendo', POR_COBRAR: 'Por cobrar', RESERVADA: 'Reservada' };

/** Barra «listas / entregadas» de una línea: unidades listas en cocina y unidades ya entregadas, sobre el total. */
function Avance({ l }: { l: LineaVivo }) {
  const total = Math.max(l.cantidad, 1);
  const pct = (n: number) => `${Math.min(100, Math.round((n / total) * 100))}%`;
  return (
    <div className="sv-mesa-avance" role="img" aria-label={`${l.listas} de ${l.cantidad} listas, ${l.despachadas} entregadas`}>
      <span className="sv-mesa-barra"><i className="listas" style={{ width: pct(l.listas) }} /><i className="entregadas" style={{ width: pct(l.despachadas) }} /></span>
      <small>{l.listas}/{l.cantidad} listas · {l.despachadas} entregadas</small>
    </div>
  );
}

/** Panel flotante de solo lectura con el pedido de una mesa. Sin montos ni teléfonos. Se cierra con la X, Esc o tocando fuera. */
export function PanelMesa({ mesa, onCerrar }: { mesa: MesaVivo; onCerrar: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;
  useEffect(() => {
    ref.current?.focus();
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar.current(); };
    const fuera = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) cerrar.current(); };
    document.addEventListener('keydown', tecla);
    document.addEventListener('pointerdown', fuera);
    return () => { document.removeEventListener('keydown', tecla); document.removeEventListener('pointerdown', fuera); };
  }, []);
  const p = mesa.pedido;
  return (
    <div ref={ref} className="sv-mesa-panel" role="dialog" aria-label={`Pedido de ${mesa.nombre}`} tabIndex={-1}>
      <div className="sv-mesa-cab">
        <h2>{mesa.nombre}</h2>
        <button type="button" className="sv-mesa-x" onClick={onCerrar} aria-label="Cerrar el pedido de la mesa">✕</button>
      </div>
      <p className="sv-mesa-meta">
        <span className="sv-mesa-estado">{ESTADO[mesa.estado]}</span>
        {p?.personas != null && <span>👥 {p.personas} {p.personas === 1 ? 'persona' : 'personas'}</span>}
        {p && <span>⏱ {p.minutos} min</span>}
        {p && <span>{p.codigo}</span>}
      </p>
      {!p && <p className="sv-mesa-vacio">{mesa.reserva ? `Reservada a las ${mesa.reserva.hora} para ${mesa.reserva.nombre}.` : 'Sin pedido en esta mesa.'}</p>}
      {p && (p.lineas?.length ?? 0) === 0 && <p className="sv-mesa-vacio">{p.productos ? `${p.productos} productos en el pedido.` : 'Sin productos todavía.'}</p>}
      {p && (p.lineas?.length ?? 0) > 0 && (
        <ul className="sv-mesa-lineas">
          {p.lineas!.map((l, i) => (
            <li key={`${l.nombre}-${i}`}>
              <span className="sv-mesa-ico" aria-hidden="true">{ICONO[l.tipo] ?? ICONO.OTRO}</span>
              <div>
                <b>{l.cantidad} × {l.nombre}</b>
                {l.tamano && <small> · {l.tamano}</small>}
                {l.opciones.length > 0 && <small className="sv-mesa-op">{l.opciones.join(', ')}</small>}
                {l.para.length > 0 && <small className="sv-mesa-op">Para: {l.para.join(', ')}</small>}
                <Avance l={l} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {p && p.areasPendientes.length > 0 && <p className="sv-mesa-areas">Áreas pendientes: {p.areasPendientes.join(', ')}</p>}
    </div>
  );
}

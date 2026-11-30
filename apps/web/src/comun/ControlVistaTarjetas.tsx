import { COLUMNAS_VISTA, ZOOM_MAX, ZOOM_MIN, type VistaTarjetas } from './useVistaTarjetas';
import './vista-tarjetas.css';

/** Barra «Por fila · Zoom · Compacta/Cómoda» para pantallas con tarjetas. `vista` viene de `useVistaTarjetas`. */
export function ControlVistaTarjetas({ vista }: { vista: VistaTarjetas }) {
  const pct = Math.round(vista.zoom * 100);
  return (
    <div className="vt-ctl" role="group" aria-label="Tamaño de las tarjetas" data-testid="control-vista">
      <span className="vt-ctl-t">Por fila</span>
      <span className="vt-seg" role="group" aria-label="Tarjetas por fila">
        {COLUMNAS_VISTA.map((c) => (
          <button key={c} type="button" aria-pressed={vista.columnas === c} onClick={() => vista.setColumnas(c)}>
            {c === 'auto' ? 'Auto' : c}
          </button>
        ))}
      </span>
      <span className="vt-ctl-t">Zoom</span>
      <button type="button" className="vt-mini" aria-label="Reducir zoom" onClick={() => vista.setZoom(vista.zoom - 0.05)}>
        −
      </button>
      <input
        type="range"
        min={Math.round(ZOOM_MIN * 100)}
        max={Math.round(ZOOM_MAX * 100)}
        step={5}
        value={pct}
        aria-label="Zoom de las tarjetas"
        onChange={(e) => vista.setZoom(Number(e.target.value) / 100)}
      />
      <button type="button" className="vt-mini" aria-label="Aumentar zoom" onClick={() => vista.setZoom(vista.zoom + 0.05)}>
        +
      </button>
      <span className="vt-pct">{pct}%</span>
      <span className="vt-seg" role="group" aria-label="Densidad">
        <button type="button" aria-pressed={!vista.comoda} onClick={() => vista.setComoda(false)}>
          Compacta
        </button>
        <button type="button" aria-pressed={vista.comoda} onClick={() => vista.setComoda(true)}>
          Cómoda
        </button>
      </span>
    </div>
  );
}

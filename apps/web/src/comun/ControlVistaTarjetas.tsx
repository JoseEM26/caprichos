import { COLUMNAS_VISTA, type VistaTarjetas } from './useVistaTarjetas';
import './vista-tarjetas.css';

/** Barra «Por fila · Compacta/Cómoda» (el zoom es fijo en 70 %) para pantallas con tarjetas. `vista` viene de `useVistaTarjetas`. */
export function ControlVistaTarjetas({ vista }: { vista: VistaTarjetas }) {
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

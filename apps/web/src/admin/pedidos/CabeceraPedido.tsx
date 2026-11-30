import type { ReactNode } from 'react';
import { IconoModalidad, claveModalidad } from './InsigniaModalidad';
import './cabecera-pedido.css';

export const ROTULO_MODALIDAD: Record<string, string> = {
  DELIVERY: 'Delivery',
  LLEVAR: 'Para llevar',
  MESA: 'Salón (en mesa)',
  LOCAL: 'En el local',
  COMER_LOCAL: 'Comer en el local',
};

export interface CabeceraPedidoProps {
  modalidad?: string | null;
  /** Correlativo del día en cocina. Sin él, el código toma su lugar (más grande). */
  numeroDia?: number | null;
  nombre?: string | null;
  codigo: string;
  /** Texto de la mesa ya resuelto («Mesa 6», «Mesas 4 y 5», «En espera de mesa»); sin valor no se pinta. */
  mesa?: string | null;
  enEsperaMesa?: boolean;
  extraDe?: string | null;
  /** Contenido de la esquina derecha, bajo el código (por ejemplo el tiempo de espera). */
  derecha?: ReactNode;
  /** Fecha corta para pedidos de otros días («29 nov»): el correlativo se repite cada día. */
  fecha?: string | null;
  /** Una línea: sin el nombre del cliente (para filas de tabla o lista). */
  sinNombre?: boolean;
}

/**
 * Cabecera común de un pedido (cocina, despacho, historial y caja): primero la modalidad como ícono circular
 * (salón, para llevar, delivery, comer aquí) para identificarla sin leer; al centro el correlativo del día en
 * grande; debajo el nombre del cliente; en la esquina, el código del pedido, siempre chico. Si no hay nombre, se dice
 * «Sin nombre»; si aún no hay correlativo (el pedido no entró a cocina), el centro muestra «—».
 */
export function CabeceraPedido({ modalidad, numeroDia, nombre, codigo, mesa, enEsperaMesa, extraDe, derecha, fecha, sinNombre }: CabeceraPedidoProps) {
  const clave = claveModalidad(modalidad);
  const rotulo = ROTULO_MODALIDAD[clave] ?? 'Pedido';
  const tieneNumero = numeroDia != null;
  const nom = nombre?.trim();
  return (
    <div className="cpd" data-testid="cabecera-pedido" data-modalidad={clave}>
      <div className="cpd-fila">
        <span className="cpd-ico" role="img" aria-label={rotulo} title={rotulo} data-testid="cabecera-modalidad">
          <IconoModalidad modalidad={clave} tamano={26} />
        </span>
        <span className="cpd-centro">
          {tieneNumero ? (
            <span className="cpd-num" data-testid="correlativo" title="Número del día en cocina">
              #{numeroDia}
            </span>
          ) : (
            <span className="cpd-num cpd-num--sin" data-testid="sin-correlativo" title="Aún sin número del día: se asigna cuando el pedido entra a cocina">
              —
            </span>
          )}
          {fecha && <span className="cpd-fecha">{fecha}</span>}
        </span>
        <span className="cpd-der">
          <span className="cpd-cod" data-testid="comanda-codigo">
            {codigo}
          </span>
          {derecha}
        </span>
      </div>
      {!sinNombre && (
        <div className="cpd-nombre" data-testid="comanda-cliente">
          {nom || <span className="cpd-sin">Sin nombre</span>}
        </div>
      )}
      {mesa && (
        <div className={`cpd-mesa${enEsperaMesa ? ' cpd-mesa--espera' : ''}`} data-testid="comanda-mesa" role="img" aria-label={mesa}>
          <span aria-hidden="true">🍽️ {mesa}</span>
        </div>
      )}
      {extraDe && (
        <div className="cpd-extra" data-testid="comanda-extra">
          EXTRA de {extraDe}
        </div>
      )}
    </div>
  );
}

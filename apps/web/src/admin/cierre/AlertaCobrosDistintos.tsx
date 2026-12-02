import './ventas-turno.css';
import type { CobroDistintoAlPedido } from './cierreApi';
import { nombreMedio } from '../pedidos/planPago';

const soles = (n: number) => `S/ ${n.toFixed(2)}`;
const texto = (l: Array<{ medio: string; monto: number | null }>) =>
  l.map((x) => (x.monto == null ? nombreMedio(x.medio) : `${nombreMedio(x.medio)} ${soles(x.monto)}`)).join(' + ');

/**
 * «Cobros que no coinciden con el pedido»: aviso plegable, no bloquea el cierre. Sin alertas no pinta nada.
 */
export function AlertaCobrosDistintos({ alertas }: { alertas?: CobroDistintoAlPedido[] }) {
  if (!alertas?.length) return null;
  return (
    <details className="vt" data-testid="alerta-cobros-distintos">
      <summary className="vt-titulo" style={{ cursor: 'pointer' }}>Cobros que no coinciden con el pedido ({alertas.length})</summary>
      <p className="vt-sub" style={{ margin: '6px 0' }}>
        Son pedidos cobrados con un medio distinto al que decía su plan de pago (es lo habitual si el cliente cambió de idea en Caja). El cierre cuenta lo cobrado: revisa que lo cobrado sea lo real y, si no, corrígelo antes de cerrar con Cambiar método de pago (o pide al administrador si la caja ya está cerrada).
      </p>
      <div className="cj2-tabla-scroll" tabIndex={0} role="region" aria-label="Cobros que no coinciden con el pedido">
        <table className="cj2-tabla">
          <thead>
            <tr>
              <th scope="col">Pedido</th>
              <th scope="col">Cobrado como</th>
              <th scope="col">El pedido dice</th>
              <th scope="col">Qué revisar</th>
            </tr>
          </thead>
          <tbody>
            {alertas.map((a) => (
              <tr key={a.codigo} data-testid="cobro-distinto-fila">
                <td>{a.codigo}</td>
                <td>{texto(a.cobradoComo)}</td>
                <td>
                  {texto(a.pedidoDice)}
                  {a.pagaCon ? ` (paga con ${soles(a.pagaCon)})` : ''}
                </td>
                <td>{a.queRevisar}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

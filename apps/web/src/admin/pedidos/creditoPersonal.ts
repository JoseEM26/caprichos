import { nombreMedio } from './planPago';
import type { Pedido } from './pedidosApi';

/**
 * Cómo se ve el estado del cobro de un pedido del personal (crédito). El pedido nace «PAGADO» en el sistema (no entra dinero
 * a caja), pero para quien lo mira lo que importa es si el crédito ya se COBRÓ al trabajador o sigue por cobrar.
 * null = no es un pedido del personal: se pinta el estado normal.
 */
export interface EstadoCreditoPersonal {
  saldado: boolean;
  /** Etiqueta corta del estado (chip de «Estado del pago»). */
  estado: string;
  /** Texto de la fila «Medio de pago»: «Crédito del personal» mientras no se cobra; el medio real cuando ya se cobró. */
  medio: string;
  /** Aclaración de una línea (cuándo se cobró o cómo se cobrará). */
  detalle: string;
  /** Chip del encabezado del pedido. */
  chip: string;
}

const fechaCorta = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Lima' });
};

export function estadoCreditoPersonal(pedido: Pick<Pedido, 'es_personal' | 'consumoPersonal' | 'pago_metodo'>): EstadoCreditoPersonal | null {
  if (!pedido.es_personal) return null;
  const c = pedido.consumoPersonal;
  const medioReal = String(c?.pago_medio ?? '');
  if (c?.pagado_en) {
    const medio = medioReal === 'PLANILLA' ? 'Descontado en planilla' : medioReal === 'MIXTO' ? 'Pago dividido' : medioReal ? nombreMedio(medioReal) : 'Cobrado al trabajador';
    const cuando = fechaCorta(c.pagado_en);
    return {
      saldado: true,
      estado: 'CRÉDITO COBRADO',
      medio,
      detalle: `Cobrado al trabajador${cuando ? ` el ${cuando}` : ''}${medioReal && medioReal !== 'PLANILLA' ? ` (${medio})` : medioReal === 'PLANILLA' ? ' (descontado en planilla)' : ''}.`,
      chip: `Crédito del personal · ya cobrado${medioReal === 'PLANILLA' ? ' (descontado en planilla)' : medioReal ? ` (${medio})` : ''}`,
    };
  }
  // Sin dato del crédito (respuesta antigua) o crédito pendiente: por cobrar
  const metodo = String(pedido.pago_metodo ?? '').toUpperCase();
  const otro = metodo && metodo !== 'CREDITO_PERSONAL' ? ` El medio indicado fue ${nombreMedio(metodo)}, pero el crédito sigue sin cobrarse: se salda en Admin › Créditos.` : '';
  return {
    saldado: false,
    estado: 'CRÉDITO POR COBRAR',
    medio: 'Crédito del personal',
    detalle: `Aún no se cobra al trabajador: se descuenta en su cuenta (fin de semana o de mes).${otro}`,
    chip: 'Crédito del personal · se paga en su cuenta',
  };
}

/**
 * ¿El pedido ya puede pasar a «En preparación» sin el clic «Pasar a preparar» de Caja?
 * Mismo criterio de «por confirmar» que el web (estadosCaja.esPorConfirmar): un pedido de carta, WhatsApp o
 * llevar con el pago pendiente sigue en COLA hasta que Caja lo confirme; mesa, pagado o coordinado pasan solos.
 */
export function listoParaPreparar(p: {
  modalidad: string | null | undefined;
  pago_estado: string | null | undefined;
  pago_coordinado_en?: Date | null;
}): boolean {
  const pago = String(p.pago_estado ?? '').toUpperCase();
  const modalidad = String(p.modalidad ?? '').toUpperCase();
  return pago === 'PAGADO' || pago === 'COORDINADO' || p.pago_coordinado_en != null || modalidad === 'MESA';
}

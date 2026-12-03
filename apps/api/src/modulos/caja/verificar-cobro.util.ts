import { Prisma } from '@prisma/client';
import { mediosSinCaptura } from './comprobante-pago.util';

/**
 * Alerta «VERIFICAR COBRO» (pedido del dueño, 03/12/2026). Solo DELIVERY cobrado por el repartidor:
 *  (a) medio digital (Yape, Plin, transferencia) sin captura vigente y legible, o
 *  (b) TARJETA, siempre (se contrasta con el voucher/lote del POS).
 * Nunca para efectivo ni para pedidos que no son delivery.
 *
 * Regla anti doble conteo (mientras la alerta está PENDIENTE):
 *  - El monto cuenta en el cierre en SU medio (cobro_pago) y se muestra aparte como «por verificar» (no cambia totales).
 *  - (Decisión 03/12) La deuda de efectivo del repartidor NO retiene el monto: solo entrega el efectivo seguro. Caja resuelve antes de cerrar la caja.
 *    porque el efectivo solo entra al cajón por lo que el repartidor ENTREGA en la liquidación (liquidadoEfectivo), no por la deuda.
 *  - Al resolver, la deuda deja de sumar ese monto: CONFIRMAR (era digital de verdad) o CORREGIR a otro medio digital;
 *    RECHAZAR o CORREGIR a efectivo devuelve el monto al plan como EFECTIVO (deuda normal de contra entrega) y
 *    el cobro digital asentado se quita, así el mismo dinero nunca está a la vez como digital y como efectivo.
 */
export const MEDIOS_VERIFICABLES = ['YAPE', 'PLIN', 'TRANSFERENCIA', 'TARJETA'] as const;
const DIGITALES_CON_CAPTURA = ['YAPE', 'PLIN', 'TRANSFERENCIA'];

export interface VerificacionNueva {
  medio: string;
  monto: number;
  motivo: 'DIGITAL_SIN_CAPTURA' | 'TARJETA';
  sinCaptura: boolean;
}

const aCent = (n: unknown) => Math.round(Number(n ?? 0) * 100);

/** Regla pura: qué renglones del plan deben verificarse. `sinCaptura` = medios digitales sin captura legible. */
export function mediosAVerificar(
  modalidad: string | null | undefined,
  plan: ReadonlyArray<{ medio: string; monto: unknown }>,
  sinCaptura: ReadonlyArray<string>,
): VerificacionNueva[] {
  if (modalidad !== 'DELIVERY') return [];
  const porMedio = new Map<string, number>();
  for (const f of plan) {
    const m = String(f.medio ?? '').toUpperCase();
    if (aCent(f.monto) <= 0) continue;
    porMedio.set(m, (porMedio.get(m) ?? 0) + aCent(f.monto));
  }
  const salida: VerificacionNueva[] = [];
  for (const [medio, cent] of porMedio) {
    if (medio === 'TARJETA') salida.push({ medio, monto: cent / 100, motivo: 'TARJETA', sinCaptura: sinCaptura.includes(medio) });
    else if (DIGITALES_CON_CAPTURA.includes(medio) && sinCaptura.includes(medio)) {
      salida.push({ medio, monto: cent / 100, motivo: 'DIGITAL_SIN_CAPTURA', sinCaptura: true });
    }
  }
  return salida;
}

type Db = Pick<Prisma.TransactionClient, 'voucherPago' | 'cobroVerificacion'>;

/**
 * Deja las alertas del pedido acordes al plan que acaba de quedar. Idempotente:
 *  - una PENDIENTE que sigue aplicando (mismo medio y monto) se conserva;
 *  - una PENDIENTE que ya no aplica pasa a REEMPLAZADA;
 *  - no se vuelve a alertar lo que Caja ya CONFIRMÓ con el mismo medio y monto.
 * `soloCerrar` = cambio hecho por Caja/Admin (manda Caja): solo se cierran las pendientes, no se crean nuevas.
 * Devuelve las alertas nuevas creadas.
 */
export async function sincronizarVerificaciones(
  tx: Db,
  args: {
    pedidoId: bigint;
    modalidad: string | null | undefined;
    plan: ReadonlyArray<{ medio: string; monto: unknown }>;
    repartidorPartyId: bigint | null;
    soloCerrar?: boolean;
  },
): Promise<VerificacionNueva[]> {
  if (args.modalidad !== 'DELIVERY') return [];
  const pendientes = await tx.cobroVerificacion.findMany({ where: { pedido_id: args.pedidoId, estado: 'PENDIENTE' } });
  let candidatas: VerificacionNueva[] = [];
  if (!args.soloCerrar) {
    const digitales = [...new Set(args.plan.map((f) => String(f.medio).toUpperCase()).filter((m) => DIGITALES_CON_CAPTURA.includes(m)))];
    const faltan = digitales.length ? await mediosSinCaptura(tx, args.pedidoId, digitales) : [];
    candidatas = mediosAVerificar(args.modalidad, args.plan, faltan);
  }
  const conservadas = new Set<string>();
  for (const p of pendientes) {
    const c = candidatas.find((x) => x.medio === p.medio && aCent(x.monto) === aCent(p.monto));
    if (c) conservadas.add(p.medio);
    else {
      await tx.cobroVerificacion.updateMany({
        where: { id: p.id, estado: 'PENDIENTE' },
        data: { estado: 'REEMPLAZADA', resuelto_en: new Date(), nota: 'Cambió la forma de pago del pedido' },
      });
    }
  }
  const nuevas: VerificacionNueva[] = [];
  for (const c of candidatas) {
    if (conservadas.has(c.medio)) continue;
    const yaConfirmada = await tx.cobroVerificacion.count({
      where: { pedido_id: args.pedidoId, medio: c.medio, monto: new Prisma.Decimal(c.monto), estado: 'CONFIRMADO' },
    });
    if (yaConfirmada > 0) continue;
    await tx.cobroVerificacion.create({
      data: {
        pedido_id: args.pedidoId,
        medio: c.medio,
        monto: new Prisma.Decimal(c.monto),
        motivo: c.motivo,
        sin_captura: c.sinCaptura,
        estado: 'PENDIENTE',
        repartidor_party_id: args.repartidorPartyId,
      },
    });
    nuevas.push(c);
  }
  return nuevas;
}

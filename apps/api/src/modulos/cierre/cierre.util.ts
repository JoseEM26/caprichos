import { aCentimos, enPesos } from '../caja/caja.calculo';
import { inicioDiaLimaDeFecha, sumarDiasFechaIso } from '../cocina/cocina.util';

export const DENOMINACIONES: number[] = [
  200, 100, 50, 20, 10,
  5, 2, 1, 0.5, 0.2, 0.1,
];

/**
 * Calcula la suma total en efectivo a partir del conteo por denominación.
 * Maneja claves numéricas y en texto (e.g. '0.5', '0.50', 0.5).
 */
export function calcularTotalConteo(conteo: Record<string, number> | undefined | null): number {
  if (!conteo || typeof conteo !== 'object') {
    return 0;
  }

  // Se suma en céntimos enteros para no acumular errores de redondeo de los floats.
  let totalCentimos = 0;
  for (const denom of DENOMINACIONES) {
    const k1 = denom.toString();
    const k2 = denom === 0.5 ? '0.50' : denom === 0.2 ? '0.20' : denom === 0.1 ? '0.10' : k1;
    // las piezas se cuentan enteras: una fracción se redondea
    const cant = Math.round(Number(
      (conteo as any)[k1] ?? (conteo as any)[k2] ?? (conteo as any)[denom] ?? 0,
    ));
    if (!isNaN(cant) && cant > 0) {
      totalCentimos += cant * Math.round(denom * 100);
    }
  }

  return totalCentimos / 100;
}

/** Medios digitales que el cierre cuadra (la clave es la del DTO y de la pantalla). */
export type ClaveDigitalCierre = 'yape' | 'plin' | 'transferencia' | 'tarjeta';

const CLAVE_DE_MEDIO_DIGITAL: Record<string, ClaveDigitalCierre> = {
  YAPE: 'yape',
  PLIN: 'plin',
  TRANSFERENCIA: 'transferencia',
  TARJETA: 'tarjeta',
};

/**
 * Día de la caja en Lima: [inicio, fin). Es el mismo criterio que usa el cálculo de pedidos del día
 * (inicioDiaLimaDeFecha), así una devolución cae en la caja del día en que se hizo, nunca en la de otro.
 */
export function rangoDiaCaja(fecha: Date): { inicio: Date; fin: Date } {
  const fechaIso = fecha.toISOString().slice(0, 10);
  return { inicio: inicioDiaLimaDeFecha(fechaIso), fin: inicioDiaLimaDeFecha(sumarDiasFechaIso(fechaIso, 1)) };
}

/**
 * Suma, por medio digital, las devoluciones hechas dentro del día de la caja [inicio, fin). Solo cuentan
 * Yape, Plin, transferencia y tarjeta: las de efectivo ya salen como egreso de caja y no se tocan aquí.
 * Devuelve montos en soles, positivos (el cierre los resta del cobrado).
 */
export function sumarDevolucionesDigitales(
  filas: Array<{ medio: string; monto_devuelto: unknown; creado_en: Date }>,
  inicio: Date,
  fin: Date,
): Record<ClaveDigitalCierre, number> {
  const centimos: Record<ClaveDigitalCierre, number> = { yape: 0, plin: 0, transferencia: 0, tarjeta: 0 };
  for (const f of filas) {
    const clave = CLAVE_DE_MEDIO_DIGITAL[(f.medio || '').trim().toUpperCase()];
    if (!clave) continue;
    if (f.creado_en < inicio || f.creado_en >= fin) continue;
    centimos[clave] += aCentimos(f.monto_devuelto);
  }
  return {
    yape: enPesos(centimos.yape),
    plin: enPesos(centimos.plin),
    transferencia: enPesos(centimos.transferencia),
    tarjeta: enPesos(centimos.tarjeta),
  };
}

/**
 * Pedidos pagados (confirmados o entregados ese día) que no tienen ningún cobro vigente: dinero que no pasó
 * por «cobrar». Quedan fuera por diseño el crédito del personal y el total 0 (una cortesía solo baja el total).
 */
export async function pagadosSinCobroDelDia(db: { pedido: { findMany: (args: any) => Promise<any[]> } }, enElDia: { gte: Date; lt: Date }) {
  const pedidos = await db.pedido.findMany({
    where: {
      pago_estado: 'PAGADO',
      estado: { not: 'ANULADO' },
      es_personal: false,
      total: { gt: 0 },
      cobros: { none: { anulado_en: null } },
      OR: [{ pago_coordinado_en: enElDia }, { entregado_en: enElDia }],
    },
    include: { planPago: true },
    orderBy: { id: 'asc' },
  });
  // Delivery pagado solo en efectivo contra entrega: no lleva cobro por diseño, su dinero entra por la
  // liquidación del repartidor (no es dinero fuera de caja). Con una parte digital sí se sigue avisando.
  return pedidos.filter((p) => !(p.modalidad === 'DELIVERY' && soloEfectivo(p)));
}

const soloEfectivo = (p: { planPago?: Array<{ medio: string; monto: unknown }> | null; pago_metodo?: string | null }) => {
  const plan = (p.planPago ?? []).filter((f) => Number(f.monto) > 0);
  return plan.length ? plan.every((f) => String(f.medio).toUpperCase() === 'EFECTIVO') : String(p.pago_metodo ?? '').toUpperCase() === 'EFECTIVO';
};

const MEDIOS_CONCRETOS = ['EFECTIVO', 'YAPE', 'PLIN', 'TARJETA', 'TRANSFERENCIA'];

export interface CobroDistintoAlPedido {
  codigo: string;
  cobradoComo: Array<{ medio: string; monto: number }>;
  /** monto null = el pedido solo dice el medio (sin plan de pago) */
  pedidoDice: Array<{ medio: string; monto: number | null }>;
  pagaCon: number | null;
  queRevisar: string;
}

/**
 * Pedidos cuyo cobro vigente NO coincide con lo que dice el propio pedido (plan de pago o pago_metodo concreto).
 * El cierre cuenta lo cobrado, así que un pedido «pagado distinto» deja el dinero en el medio equivocado. No bloquea.
 * Sin falsos positivos: se ignora pago_preferido (la carta lo llena con lo que eligió el cliente), el MIXTO sin plan,
 * los cobros Culqi y el crédito del personal; con plan, solo se comparan montos si plan y cobro suman lo mismo.
 */
export function cobrosDistintosAlPedido(
  pedidos: Array<{
    codigo: string;
    es_personal?: boolean | null;
    pago_metodo?: string | null;
    paga_con?: unknown;
    planPago?: Array<{ medio: string; monto: unknown }> | null;
    cobros: Array<{ credito_personal?: boolean | null; pagos: Array<{ medio: string; monto: unknown; origen?: string | null }> }>;
  }>,
): CobroDistintoAlPedido[] {
  const sumar = (filas: Array<{ medio: string; monto: unknown }>) => {
    const m = new Map<string, number>();
    for (const f of filas) {
      const k = String(f.medio ?? '').trim().toUpperCase();
      m.set(k, (m.get(k) ?? 0) + aCentimos(f.monto));
    }
    for (const [k, v] of m) if (v <= 0) m.delete(k);
    return m;
  };
  const lista = (m: Map<string, number>) => [...m].map(([medio, c]) => ({ medio, monto: enPesos(c) }));
  const total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
  const salida: CobroDistintoAlPedido[] = [];
  for (const p of pedidos) {
    if (p.es_personal || !p.cobros.length) continue;
    if (p.cobros.some((c) => c.credito_personal)) continue;
    const pagos = p.cobros.flatMap((c) => c.pagos);
    if (pagos.some((x) => x.origen === 'CULQI' || /CULQI/i.test(String(x.medio)))) continue;
    const cobrado = sumar(pagos);
    if (!cobrado.size) continue;
    const plan = sumar(p.planPago ?? []);
    const metodo = String(p.pago_metodo ?? '').trim().toUpperCase();
    let distinto = false;
    let dice: CobroDistintoAlPedido['pedidoDice'];
    let revisar = '';
    if (plan.size) {
      dice = lista(plan);
      const mismosMedios = plan.size === cobrado.size && [...plan.keys()].every((k) => cobrado.has(k));
      if (!mismosMedios) {
        distinto = true;
        revisar = 'Los medios del cobro no son los del pedido';
      } else if (Math.abs(total(plan) - total(cobrado)) <= 1 && [...plan].some(([k, v]) => Math.abs(v - cobrado.get(k)!) > 1)) {
        distinto = true;
        revisar = 'Los montos por medio del cobro no son los del pedido';
      }
    } else if (MEDIOS_CONCRETOS.includes(metodo)) {
      dice = [{ medio: metodo, monto: null }];
      if (cobrado.size !== 1 || !cobrado.has(metodo)) {
        distinto = true;
        revisar = 'El cobro no es solo ' + metodo.toLowerCase();
      }
    } else continue;
    if (!distinto) continue;
    const pagaCon = p.paga_con == null ? null : Number(p.paga_con);
    salida.push({ codigo: p.codigo, cobradoComo: lista(cobrado), pedidoDice: dice, pagaCon: pagaCon && pagaCon > 0 ? pagaCon : null, queRevisar: revisar });
  }
  return salida;
}

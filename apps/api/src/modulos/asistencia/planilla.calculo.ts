// Cálculo puro de la planilla (sin BD): sueldo semanal/mensual, período, pago por jornada y neto.
// Dinero con redondeo a céntimos. Reglas del dueño (09/11/2026):
// Valor hora por persona (método): DIAS_HORAS (sueldo mensual ÷ días del mes ÷ horas por día, defecto 24 y 9),
// TARIFA_HORA (monto fijo por hora) o PROGRAMADAS (sueldo del período ÷ horas programadas, el método anterior).
// pago = horas trabajadas válidas × valor hora (sin tope por el sueldo en DIAS_HORAS/TARIFA_HORA). Tardanza (pasada la
// tolerancia, 10/11/2026): ese tiempo NO se paga y además hay una PENALIDAD = minutos × (valor hora ÷ 60) × factor%
// (defecto 100: pierde el doble; 0 = sin penalidad). Lo no trabajado por salir antes no se paga. El break SE PAGA
// (la jornada programada es salida − entrada). La hora extra solo suma si el admin la aprueba, a valor hora × multiplicador.

import { EstadoJornada, MarcaCalc, Turno, aHoraTexto, sumarDias, diaSemana } from './asistencia.calculo';
import { rangosSeCruzan } from './vacaciones.calculo';

export type Modalidad = 'SEMANAL' | 'MENSUAL';

export const PENALIDAD_TARDANZA_PCT_DEFECTO = 100;
export const MULTIPLICADOR_EXTRA_DEFECTO = 1.25;
export const DIAS_MES_DEFECTO = 24;
export const HORAS_DIA_DEFECTO = 9;

export type MetodoValorHora = 'DIAS_HORAS' | 'TARIFA_HORA' | 'PROGRAMADAS';
export const METODOS_VALOR_HORA: readonly MetodoValorHora[] = ['DIAS_HORAS', 'TARIFA_HORA', 'PROGRAMADAS'];
/** Etiqueta de los descuentos (ajustes manuales, cuotas de préstamo y descuentos recurrentes). */
export const CATEGORIAS_DESCUENTO = ['CONSUMO', 'MERMA', 'DANO', 'PRESTAMO', 'NETFLIX', 'OTRO'] as const;
export type CategoriaDescuento = (typeof CATEGORIAS_DESCUENTO)[number];

export interface ParamsValorHora {
  metodo: MetodoValorHora;
  sueldoMensual: number;
  diasMes?: number;
  horasDia?: number;
  tarifaHora?: number;
}

/** Valor hora exacto (sin redondear) del método elegido; null en PROGRAMADAS (depende de las horas del período). */
export function valorHoraPersona(p: ParamsValorHora): number | null {
  if (p.metodo === 'PROGRAMADAS') return null;
  if (p.metodo === 'TARIFA_HORA') return Math.max(0, p.tarifaHora ?? 0);
  const dias = p.diasMes && p.diasMes > 0 ? p.diasMes : DIAS_MES_DEFECTO;
  const horas = p.horasDia && p.horasDia > 0 ? p.horasDia : HORAS_DIA_DEFECTO;
  return p.sueldoMensual / dias / horas;
}

/** Pago por día del Excel: valor hora × horas por día (DIAS_HORAS) o sueldo mensual ÷ días del mes. */
export const pagoPorDiaPersona = (p: ParamsValorHora): number | null =>
  p.metodo === 'DIAS_HORAS' ? redondear2(p.sueldoMensual / (p.diasMes && p.diasMes > 0 ? p.diasMes : DIAS_MES_DEFECTO)) : null;

/** Minutos a «H h M min» para el resumen estilo Excel. */
export const horasYMinutos = (min: number): { horas: number; minutos: number } => ({ horas: Math.floor(min / 60), minutos: min % 60 });

export const redondear2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

/** Dado el sueldo de una modalidad, el otro: semanal = mensual×12/52; mensual = semanal×52/12. */
export function sueldoEquivalente(modalidad: Modalidad, monto: number): { semanal: number; mensual: number } {
  if (modalidad === 'MENSUAL') return { semanal: redondear2((monto * 12) / 52), mensual: redondear2(monto) };
  return { semanal: redondear2(monto), mensual: redondear2((monto * 52) / 12) };
}

/** Período (lunes a domingo, o mes calendario) que contiene la fecha ISO. */
export function periodoDe(modalidad: Modalidad, fecha: string): { desde: string; hasta: string } {
  if (modalidad === 'SEMANAL') {
    const atras = (diaSemana(fecha) + 6) % 7; // lunes = 0
    const desde = sumarDias(fecha, -atras);
    return { desde, hasta: sumarDias(desde, 6) };
  }
  const [a, m] = fecha.split('-').map(Number);
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return { desde: `${a}-${mm}-01`, hasta: `${a}-${mm}-${String(dias).padStart(2, '0')}` };
}

/** Estados con los que la jornada se puede pagar tal cual. */
const PAGABLES: readonly EstadoJornada[] = ['CUMPLIO', 'TARDANZA', 'SALIO_ANTES', 'SALIO_DESPUES'];
/** Estados que impiden marcar el período como pagado hasta que el admin los corrija. */
export const ESTADOS_PENDIENTES: readonly EstadoJornada[] = ['INCOMPLETO', 'SIN_SALIDA', 'A_REVISAR'];

export interface DiaEntrada {
  jornada: string;
  estado: EstadoJornada;
  turno: Turno | null;
  /** Marcas que cuentan, ya con su rol interpretado (ver asistencia.interpretacion.ts). */
  marcas: MarcaCalc[];
  /** Informativo (tiempo de break marcado); NO se descuenta: el break se paga. */
  breakMin?: number;
}

export interface DiaPlanilla {
  jornada: string;
  estado: EstadoJornada | 'VACACIONES';
  programadaMin: number;
  /** Minutos trabajados dentro del turno (el break cuenta como trabajado; sin extra ni tardanza). */
  trabajadaMin: number;
  /** Minutos de tardanza pasada la tolerancia (no se pagan y llevan penalidad). */
  tardanzaMin: number;
  /** Minutos del turno no trabajados por salir antes (no se pagan). */
  salidaAnticipadaMin: number;
  /** Minutos fuera del turno (antes de entrar o después de salir) pasada la tolerancia. */
  extraMin: number;
  /** Feriado activo ese día: multiplicador del valor hora para las horas trabajadas y la tardanza (vacío = 1). */
  recargo?: number;
  /** Día de descanso (sin horario) en que marcó entrada y salida: sus horas van como extra y solo se pagan si el admin las aprueba. */
  descansoTrabajado?: boolean;
  /** Valor hora vigente ESE día (sueldo con vigencia). Ausente = el de la persona para todo el período. */
  valorHora?: number;
  /** Tramo pagable del turno (minutos del día, con tardanza y salida anticipada ya descontadas). Para partir por la hora de la tarifa especial. */
  ventana?: { ini: number; fin: number };
  /** Descanso trabajado: entrada y salida reales (minutos del día). La extra va entera en este tramo. */
  descansoVentana?: { ini: number; fin: number };
  /** Tarifa especial que rige ESE día: lo trabajado desde `desdeMin` se paga a `tarifaHora` (sin recargo de feriado). */
  tarifaEspecial?: { desdeMin: number; tarifaHora: number };
}

/** Regla de tarifa especial de una persona (fila de tarifa_especial_persona). diaSemana: 0 = domingo. */
export interface ReglaTarifaEspecial {
  diaSemana: number;
  desdeMin: number;
  tarifaHora: number;
  vigenteDesde: string;
  vigenteHasta: string | null;
  activa: boolean;
}

/**
 * Pago de una jornada a un valor hora dado: trabajadas × valor hora × recargo del feriado (+ extra aprobada, sin recargo).
 * La penalidad por tardanza se calcula aparte (penalidadTardanzaDia) y se RESTA en los descuentos.
 * Única fuente de la fórmula: la usan el total de la planilla y el «ganado por día» de Mi asistencia.
 */
/** Recargo del feriado del día. Con tarifa especial NO hay recargo: la tarifa especial reemplaza al feriado ese día. */
const recargoDe = (d: DiaPlanilla): number => (d.tarifaEspecial ? 1 : (d.recargo ?? 1));
/** Minutos de la ventana que caen desde `desde` en adelante. */
const minDesde = (v: { ini: number; fin: number } | undefined, desde: number): number => (v ? Math.max(0, v.fin - Math.max(v.ini, desde)) : 0);
/** Minutos trabajados del turno que se pagan a la tarifa especial (lo que cae desde la hora configurada). */
export const trabajadaEspecialMin = (d: DiaPlanilla): number =>
  d.tarifaEspecial ? Math.min(d.trabajadaMin, minDesde(d.ventana, d.tarifaEspecial.desdeMin)) : 0;
/** Minutos de extra que se pagan a la tarifa especial: en un día con turno, toda la extra; en descanso trabajado, solo desde la hora. */
export const extraEspecialMin = (d: DiaPlanilla): number => {
  if (!d.tarifaEspecial) return 0;
  return d.descansoTrabajado ? Math.min(d.extraMin, minDesde(d.descansoVentana, d.tarifaEspecial.desdeMin)) : d.extraMin;
};
export const pagoTrabajadoDia = (d: DiaPlanilla, vh: number): number => {
  const esp = trabajadaEspecialMin(d);
  return ((d.trabajadaMin - esp) / 60) * (d.valorHora ?? vh) * recargoDe(d) + (esp / 60) * (d.tarifaEspecial?.tarifaHora ?? 0);
};
/** Penalidad del día = minutos de tardanza × (valor hora ÷ 60) × recargo del feriado × factor%. Proporcional, sin redondear a horas. */
export const penalidadTardanzaDia = (d: DiaPlanilla, vh: number, factorPct: number): number =>
  redondear2((d.tardanzaMin / 60) * (d.valorHora ?? vh) * recargoDe(d) * (factorPct / 100));
export const pagoDia = (d: DiaPlanilla, vh: number, extraAprobada: boolean, multExtra = 1): number =>
  pagoTrabajadoDia(d, vh) + (extraAprobada ? pagoExtraDia(d, vh, multExtra) : 0);
/** Extra de un día: el descanso trabajado (día sin horario) se paga a valor hora normal; el 1,25 es solo para la extra de un día con turno. */
/** Segundo tramo de la extra de un día: desde `desdeMin` minutos extra del día se paga a `mult` en vez del multiplicador normal. */
export interface TramoExtra { mult: number; desdeMin: number }
export const pagoExtraDia = (d: DiaPlanilla, vh: number, multExtra = 1, tramo?: TramoExtra | null): number => {
  const esp = extraEspecialMin(d);
  const regular = d.extraMin - esp;
  const v = d.valorHora ?? vh;
  const especial = (esp / 60) * (d.tarifaEspecial?.tarifaHora ?? 0);
  if (d.descansoTrabajado) return (regular / 60) * v + especial;
  // Sin tramo (o apagado) todo va al multiplicador normal, como siempre
  const normales = tramo && tramo.desdeMin > 0 ? Math.min(regular, tramo.desdeMin) : regular;
  const altos = regular - normales;
  return (normales / 60) * v * multExtra + (altos / 60) * v * (tramo?.mult ?? multExtra) + especial;
};
/** Tramo de la extra según la configuración: null si está apagado (extra35DesdeHoras = 0) o si no hay segundo multiplicador. */
export const tramoExtraDe = (e: { multiplicadorExtra35?: number; extra35DesdeMin?: number }): TramoExtra | null =>
  e.multiplicadorExtra35 && e.extra35DesdeMin && e.extra35DesdeMin > 0 ? { mult: e.multiplicadorExtra35, desdeMin: e.extra35DesdeMin } : null;

/** Regla de tarifa especial que rige una jornada: activa, mismo día de la semana y dentro de su vigencia. */
export function reglaTarifaDelDia(reglas: readonly ReglaTarifaEspecial[], jornada: string): ReglaTarifaEspecial | null {
  const ds = diaSemana(jornada);
  return reglas.find((r) => r.activa && r.diaSemana === ds && r.vigenteDesde <= jornada && (r.vigenteHasta === null || jornada <= r.vigenteHasta)) ?? null;
}

/** Marca el día con la tarifa especial que le toca (no en vacaciones). Sin regla, el día sale igual. */
export function aplicarTarifaEspecial(d: DiaPlanilla, reglas: readonly ReglaTarifaEspecial[]): DiaPlanilla {
  if (d.estado === 'VACACIONES') return d;
  const r = reglaTarifaDelDia(reglas, d.jornada);
  return r ? { ...d, tarifaEspecial: { desdeMin: r.desdeMin, tarifaHora: r.tarifaHora } } : d;
}

/** Resumen del día para la pantalla y Mis pagos. Las horas especiales de la extra cuentan solo si el admin la aprobó. */
export function resumenTarifaEspecial(d: DiaPlanilla, extraAprobada: boolean) {
  if (!d.tarifaEspecial) return null;
  const { desdeMin, tarifaHora } = d.tarifaEspecial;
  const min = trabajadaEspecialMin(d) + (extraAprobada ? extraEspecialMin(d) : 0);
  return {
    desdeHora: aHoraTexto(desdeMin),
    tarifaHora,
    horasEspecialesH: redondear2(min / 60),
    ganadoEspecial: redondear2((min / 60) * tarifaHora),
  };
}

/** Validación pura de una regla. `otras` = reglas de la misma persona (solo las activas chocan). Devuelve el motivo o null. */
export function validarReglaTarifa(
  r: ReglaTarifaEspecial,
  otras: ReadonlyArray<{ diaSemana: number; vigenteDesde: string; vigenteHasta: string | null }>,
): string | null {
  if (!Number.isInteger(r.diaSemana) || r.diaSemana < 0 || r.diaSemana > 6) return 'El día de la semana no es válido';
  if (!Number.isInteger(r.desdeMin) || r.desdeMin < 0 || r.desdeMin > 1439) return 'La hora «desde» no es válida';
  if (!(r.tarifaHora > 0)) return 'La tarifa por hora debe ser mayor que cero';
  if (r.vigenteHasta !== null && r.vigenteHasta < r.vigenteDesde) return 'La fecha «hasta» no puede ser anterior a «desde»';
  if (r.activa) {
    const hasta = (f: string | null) => f ?? '9999-12-31';
    const choca = otras.some((o) => o.diaSemana === r.diaSemana && rangosSeCruzan({ desde: r.vigenteDesde, hasta: hasta(r.vigenteHasta) }, { desde: o.vigenteDesde, hasta: hasta(o.vigenteHasta) }));
    if (choca) return 'Ya hay una tarifa especial activa para ese día de la semana en esas fechas';
  }
  return null;
}

/** Jornada de una persona: minutos programados, trabajados válidos, tardanza, salida anticipada y extra. */
export function calcularDiaPlanilla(dia: DiaEntrada, tolerancia: number): DiaPlanilla {
  const base: DiaPlanilla = {
    jornada: dia.jornada,
    estado: dia.estado,
    programadaMin: dia.turno ? dia.turno.salida - dia.turno.entrada : 0, // break pagado: entra en las horas programadas
    trabajadaMin: 0,
    tardanzaMin: 0,
    salidaAnticipadaMin: 0,
    extraMin: 0,
  };
  const t = dia.turno;
  if (!t && dia.estado === 'A_REVISAR' && dia.marcas.length > 0 && dia.marcas.every((m) => m.estado !== 'A_REVISAR')) {
    const e = dia.marcas.find((m) => m.tipo === 'ENTRADA');
    const sa = [...dia.marcas].reverse().find((m) => m.tipo === 'SALIDA');
    if (e && sa && sa.minutos > e.minutos) return { ...base, extraMin: sa.minutos - e.minutos, descansoTrabajado: true, descansoVentana: { ini: e.minutos, fin: sa.minutos } };
  }
  if (!t || !PAGABLES.includes(dia.estado)) return base;
  const entrada = dia.marcas.find((m) => m.tipo === 'ENTRADA');
  const salida = [...dia.marcas].reverse().find((m) => m.tipo === 'SALIDA');
  if (!entrada || !salida) return base;

  const antes = t.entrada - entrada.minutos; // >0 llegó antes
  const tarde = entrada.minutos - t.entrada; // >0 llegó tarde
  let inicio = entrada.minutos;
  if (antes > 0) {
    // Solo cuenta lo realmente trabajado antes del turno: si salió antes de que empiece, no se paga el tiempo que no estuvo
    const extraAntes = Math.min(salida.minutos, t.entrada) - entrada.minutos;
    if (extraAntes > tolerancia) base.extraMin += extraAntes;
    inicio = t.entrada;
  } else if (tarde <= tolerancia) {
    inicio = t.entrada; // dentro de la tolerancia: se paga completo
  } else {
    base.tardanzaMin = tarde;
  }

  const despues = salida.minutos - t.salida; // >0 salió después
  const temprano = t.salida - salida.minutos; // >0 salió antes
  let fin = salida.minutos;
  if (despues > 0) {
    // Igual al final: si entró cuando el turno ya había terminado, solo cuenta desde su entrada
    const extraDespues = salida.minutos - Math.max(entrada.minutos, t.salida);
    if (extraDespues > tolerancia) base.extraMin += extraDespues;
    fin = t.salida;
  } else if (temprano > 0 && temprano <= tolerancia) {
    fin = t.salida;
  } else if (temprano > 0) {
    base.salidaAnticipadaMin = temprano;
  }

  // El break se paga: no se descuenta del tiempo entre entrada y salida.
  base.trabajadaMin = Math.min(base.programadaMin, Math.max(0, fin - inicio));
  base.ventana = { ini: inicio, fin };
  return base;
}

export interface ConsumoPlanilla {
  id: string;
  monto: number;
  cobrar: boolean;
  [extra: string]: unknown;
}

export interface EntradaPlanilla {
  modalidad: Modalidad;
  /** Sueldo del período (semanal o mensual según la modalidad). */
  sueldoPeriodo: number;
  dias: DiaPlanilla[];
  /** Factor de la penalidad por tardanza (% del valor del tiempo no pagado). 0 = sin penalidad. */
  penalidadTardanzaPct: number;
  /** Jornadas (ISO) cuyas horas extra aprobó el admin. */
  extrasAprobadas: ReadonlySet<string>;
  consumos: ConsumoPlanilla[];
  descuentos: number[];
  adelantos: number[];
  /** Montos de vacaciones pagadas (liquidadas en dinero) del período: ingreso adicional con su línea. */
  vacacionesPagadas?: number[];
  /** Valor hora exacto de la persona (DIAS_HORAS o TARIFA_HORA). Ausente = PROGRAMADAS (sueldo ÷ horas programadas). */
  valorHora?: number;
  /** Multiplicador de la hora extra aprobada (defecto 1: método PROGRAMADAS no cambia). */
  multiplicadorExtra?: number;
  /** Segundo tramo de la extra aprobada (modo normal): multiplicador y minutos extra del día desde los que rige. Sin efecto en modo planilla. */
  multiplicadorExtra35?: number;
  extra35DesdeMin?: number;
  /**
   * Modo «planilla» (por persona): horas del PERÍODO a partir de las cuales hay hora extra. Con valor, todo lo trabajado
   * (dentro y fuera del turno) se paga a valor hora normal sin aprobación y solo el exceso sobre este umbral lleva el recargo
   * (multiplicadorExtra − 1). null/ausente = regla de siempre (extra fuera del turno, solo si el admin la aprueba).
   */
  horasExtraDesde?: number | null;
  /** Solo modo planilla: días de la semana (0 = domingo) que se pagan aunque no se trabajen, con las horas de su turno. */
  descansosPagados?: readonly number[];
  /** Solo modo planilla: descanso FIJO por período (N días × H horas, como el Excel). Si está, se usa en vez de `descansosPagados`.
   *  `factor` prorratea un rango libre (días del rango ÷ días del período completo; 1 = período completo). */
  descansoFijo?: { dias: number; horas: number; factor?: number } | null;
  /** Vínculo laboral: un descanso pagado no cae antes del ingreso ni después del cese (ISO; null/ausente = sin límite). */
  vinculoDesde?: string | null;
  vinculoHasta?: string | null;
  /** Descuentos con etiqueta (ajustes manuales, cuotas de préstamo, Netflix y otros recurrentes). */
  lineasDescuento?: Array<{ categoria: string; monto: number }>;
  /** «Adicional» del Excel: bonos y ajustes positivos. */
  bonos?: number[];
}

export interface ResultadoPlanilla {
  pagoVacaciones: number;
  programadaMin: number;
  trabajadaMin: number;
  tardanzaMin: number;
  salidaAnticipadaMin: number;
  extraMin: number;
  extraAprobadaMin: number;
  valorHora: number;
  pagoTrabajado: number;
  /** Penalidad por tardanza (se resta). */
  penalidadTardanza: number;
  penalidadTardanzaDetalle: Array<{ fecha: string; minutos: number; monto: number }>;
  /** Pago de la extra: modo normal = aprobadas × multiplicador; modo planilla = TODAS las horas fuera del turno a valor hora normal (sin recargo). */
  pagoExtra: number;
  /** Umbral de horas extra del período (modo planilla); null = modo normal. */
  umbralExtraHoras: number | null;
  /** Modo planilla: horas del período (dentro + fuera del turno, sin vacaciones) en minutos. 0 en modo normal. */
  horasPeriodoMin: number;
  /** Modo planilla: minutos por encima del umbral (los únicos con recargo). */
  extraSobreUmbralMin: number;
  /** Modo planilla: recargo (mult − 1) sobre el exceso. Va APARTE de pagoExtra y se suma a `ganado`. */
  recargoExtra: number;
  /** Modo planilla: fechas (ISO) de los descansos pagados. [] en modo normal. */
  descansosPagadosDias: string[];
  /** Modo planilla: minutos pagados por descansos (no cuentan en las horas del período). */
  descansosPagadosMin: number;
  /** Modo planilla: pago de los descansos a valor hora normal (×1). Se suma a `ganado`. */
  pagoDescansos: number;
  /** Modo planilla con descanso fijo: N días × H horas por período (null = descansos por días de la semana o ninguno). */
  descansosFijos: { dias: number; horas: number } | null;
  ganado: number;
  consumosCobrados: number;
  consumosPendientes: number;
  descuentos: number;
  adelantos: number;
  /** Valor hora sin redondear (el que se usa en los cálculos). */
  valorHoraExacto: number;
  /** Bonos / ajustes positivos. */
  adicional: number;
  /** Descuentos agrupados por etiqueta (incluye CONSUMO si se cobran en este pago). */
  descuentosPorCategoria: Record<string, number>;
  /** NETO del Excel: ganado + adicional − consumos − descuentos − penalidad (antes de restar adelantos). */
  netoAPagar: number;
  /** DIFERENCIA del Excel: neto a pagar − adelantos (lo que se transfiere). */
  neto: number;
}

/** Umbral válido del modo planilla (> 0) o null. */
export const umbralExtraDe = (e: Pick<EntradaPlanilla, 'horasExtraDesde'>): number | null => (e.horasExtraDesde != null && e.horasExtraDesde > 0 ? e.horasExtraDesde : null);

/** Modo planilla: horas del período, exceso sobre el umbral y su recargo. Única fuente (la usan el total y el detalle por movimientos). */
export function extraPlanilla(e: EntradaPlanilla, vh: number): { horasPeriodoMin: number; extraSobreUmbralMin: number; recargo: number } {
  const umbral = umbralExtraDe(e);
  if (umbral === null) return { horasPeriodoMin: 0, extraSobreUmbralMin: 0, recargo: 0 };
  const horasPeriodoMin = e.dias.filter((d) => d.estado !== 'VACACIONES').reduce((a, d) => a + d.trabajadaMin + d.extraMin, 0);
  const extraSobreUmbralMin = Math.max(0, horasPeriodoMin - Math.round(umbral * 60));
  return { horasPeriodoMin, extraSobreUmbralMin, recargo: redondear2((extraSobreUmbralMin / 60) * vh * ((e.multiplicadorExtra ?? 1) - 1)) };
}

/**
 * Descansos pagados (solo modo planilla): cada fecha del período cuyo día de la semana esté en `descansosPagados` se paga
 * SIEMPRE (×1 al valor hora exacto, sin recargo de feriado) con las horas del turno programado de ESE día; sin turno, el
 * promedio de los demás días con turno; sin ninguno, 0. Una vacación tomada ese día no se paga doble. No entra en las horas
 * del umbral. Única fuente: la usan el total y el detalle por movimientos.
 */
export function descansosPagadosPlanilla(e: EntradaPlanilla, vh: number): { dias: Array<{ fecha: string; min: number; pago: number }>; min: number; pago: number; fijo: { dias: number; horas: number } | null } {
  const f = e.descansoFijo;
  if (umbralExtraDe(e) !== null && f && f.dias > 0 && f.horas > 0) {
    const k = f.factor ?? 1;
    return { dias: [], min: Math.round(f.dias * f.horas * 60 * k), pago: redondear2(f.dias * f.horas * vh * k), fijo: { dias: f.dias, horas: f.horas } };
  }
  const sem = new Set(e.descansosPagados ?? []);
  if (umbralExtraDe(e) === null || sem.size === 0) return { dias: [], min: 0, pago: 0, fijo: null };
  const conTurno = e.dias.filter((d) => d.programadaMin > 0);
  const promedio = conTurno.length ? Math.round(conTurno.reduce((a, d) => a + d.programadaMin, 0) / conTurno.length) : 0;
  const dias = e.dias
    // No se paga un descanso antes del ingreso ni después del cese. (Un día con FALTA SÍ se paga: regla del dueño, «se paga SIEMPRE».)
    .filter((d) => sem.has(diaSemana(d.jornada)) && d.estado !== 'VACACIONES' && !(e.vinculoDesde && d.jornada < e.vinculoDesde) && !(e.vinculoHasta && d.jornada > e.vinculoHasta))
    .map((d) => {
      const min = d.programadaMin > 0 ? d.programadaMin : promedio;
      return { fecha: d.jornada, min, pago: (min / 60) * (d.valorHora ?? vh) };
    })
    .filter((x) => x.min > 0)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  return { dias, min: dias.reduce((a, x) => a + x.min, 0), pago: redondear2(dias.reduce((a, x) => a + x.pago, 0)), fijo: null };
}

export function calcularPlanilla(e: EntradaPlanilla): ResultadoPlanilla {
  const suma = (f: (d: DiaPlanilla) => number) => e.dias.reduce((a, d) => a + f(d), 0);
  const programadaMin = suma((d) => d.programadaMin);
  const trabajadaMin = suma((d) => d.trabajadaMin);
  const tardanzaMin = suma((d) => d.tardanzaMin);
  const salidaAnticipadaMin = suma((d) => d.salidaAnticipadaMin);
  const extraMin = suma((d) => d.extraMin);
  const umbral = umbralExtraDe(e);
  // Modo planilla: toda la extra se paga (sin aprobación); modo normal: solo la aprobada por el admin.
  const paga = (d: DiaPlanilla) => umbral !== null || e.extrasAprobadas.has(d.jornada);
  const extraAprobadaMin = e.dias.filter(paga).reduce((a, d) => a + d.extraMin, 0);

  const vh = e.valorHora !== undefined ? e.valorHora : programadaMin > 0 ? e.sueldoPeriodo / (programadaMin / 60) : 0;
  const mult = e.multiplicadorExtra ?? 1;
  // Las horas del período para el valor hora NO cambian por feriado; solo el pago de esas horas lleva recargo.
  const pagoTrabajado = redondear2(e.dias.reduce((a, d) => a + pagoTrabajadoDia(d, vh), 0));
  // Modo planilla: las horas fuera del turno van a valor hora normal (×1); el recargo del exceso va aparte (extraPlanilla).
  const pagoExtra = redondear2(e.dias.filter(paga).reduce((a, d) => a + pagoExtraDia(d, vh, umbral !== null ? 1 : mult, umbral !== null ? null : tramoExtraDe(e)), 0));
  const xp = extraPlanilla(e, vh);
  const dp = descansosPagadosPlanilla(e, vh);
  const total = (xs: number[]) => redondear2(xs.reduce((a, x) => a + x, 0));
  const pagoVacaciones = total(e.vacacionesPagadas ?? []);
  const ganado = redondear2(pagoTrabajado + pagoExtra + xp.recargo + dp.pago + pagoVacaciones);
  const penalidadTardanzaDetalle = e.dias
    .filter((d) => d.tardanzaMin > 0)
    .map((d) => ({ fecha: d.jornada, minutos: d.tardanzaMin, monto: penalidadTardanzaDia(d, vh, e.penalidadTardanzaPct) }))
    .filter((x) => x.monto > 0);
  const penalidadTardanza = redondear2(penalidadTardanzaDetalle.reduce((a, x) => a + x.monto, 0));

  const consumosCobrados = total(e.consumos.filter((c) => c.cobrar).map((c) => c.monto));
  const consumosPendientes = total(e.consumos.filter((c) => !c.cobrar).map((c) => c.monto));
  const lineas = e.lineasDescuento ?? [];
  const descuentos = redondear2(total(e.descuentos) + total(lineas.map((l) => l.monto)));
  const adelantos = total(e.adelantos);
  const adicional = total(e.bonos ?? []);
  const porCat: Record<string, number> = {};
  const sumar = (c: string, m: number) => { if (m) porCat[c] = redondear2((porCat[c] ?? 0) + m); };
  sumar('CONSUMO', consumosCobrados);
  sumar('OTRO', total(e.descuentos));
  sumar('TARDANZA', penalidadTardanza);
  lineas.forEach((l) => sumar(l.categoria, l.monto));
  const netoAPagar = redondear2(ganado + adicional - consumosCobrados - descuentos - penalidadTardanza);
  return {
    programadaMin,
    trabajadaMin,
    tardanzaMin,
    salidaAnticipadaMin,
    extraMin,
    extraAprobadaMin,
    valorHora: redondear2(vh),
    pagoTrabajado,
    penalidadTardanza,
    penalidadTardanzaDetalle,
    pagoExtra,
    umbralExtraHoras: umbral,
    horasPeriodoMin: xp.horasPeriodoMin,
    extraSobreUmbralMin: xp.extraSobreUmbralMin,
    recargoExtra: xp.recargo,
    descansosPagadosDias: dp.dias.map((x) => x.fecha),
    descansosPagadosMin: dp.min,
    pagoDescansos: dp.pago,
    descansosFijos: dp.fijo,
    pagoVacaciones,
    ganado,
    consumosCobrados,
    consumosPendientes,
    descuentos,
    adelantos,
    valorHoraExacto: vh,
    adicional,
    descuentosPorCategoria: porCat,
    netoAPagar,
    neto: redondear2(netoAPagar - adelantos),
  };
}

export interface MovimientoPlanilla {
  /** Día (ISO) en que ocurrió; null = «Del período» (cuotas, recurrentes, consumos de períodos anteriores, redondeo). */
  fecha: string | null;
  concepto: string;
  /** Con signo: + suma al neto, − resta. INFO = 0. */
  monto: number;
  detalle?: string;
  tipo: 'INGRESO' | 'RESTA' | 'INFO';
}

export interface DatosMovimientos {
  consumos: Array<{ fecha: string; monto: number; cobrar: boolean; anterior?: boolean; pedido?: string }>;
  ajustes: Array<{ tipo: string; fecha: string; monto: number; motivo?: string | null; etiqueta?: string }>;
  cuotas: Array<{ numero: number; numCuotas: number; monto: number }>;
  recurrentes: Array<{ nombre: string; signo: 'BONO' | 'DESCUENTO'; monto: number; detalle?: string }>;
  vacacionesPagadas: Array<{ fecha: string; monto: number; dias?: number }>;
  /** Propinas por día (ya sumadas en `bonos`): una línea de ingreso por cada una. */
  propinas?: Array<{ fecha: string; concepto: string; monto: number; detalle?: string }>;
  /** Modo planilla: jornadas quitadas por el admin (con sus minutos extra reales, que ya no se pagan). */
  extrasQuitadas?: Map<string, number>;
}

const hm = (min: number): string => [min >= 60 ? `${Math.floor(min / 60)} h` : '', min % 60 ? `${min % 60} min` : ''].filter(Boolean).join(' ');

/**
 * Cada movimiento del neto en el día en que ocurrió. Reutiliza las funciones por día (misma fórmula que calcularPlanilla)
 * y cierra con una línea «Ajuste por redondeo» para que la suma sea exactamente `neto`. Los datos de `x` son los mismos
 * que alimentan `e` (consumos cobrados, descuentos, bonos, adelantos, cuotas y recurrentes activos).
 */
export function movimientosPlanilla(e: EntradaPlanilla, x: DatosMovimientos, neto: number, vhExacto: number): MovimientoPlanilla[] {
  const mult = e.multiplicadorExtra ?? 1;
  const umbral = umbralExtraDe(e);
  const out: MovimientoPlanilla[] = [];
  const ing = (fecha: string | null, concepto: string, monto: number, detalle?: string) => out.push({ fecha, concepto, monto: redondear2(monto), detalle, tipo: 'INGRESO' });
  const res = (fecha: string | null, concepto: string, monto: number, detalle?: string) => out.push({ fecha, concepto, monto: -redondear2(monto), detalle, tipo: 'RESTA' });
  const info = (fecha: string | null, concepto: string, detalle?: string) => out.push({ fecha, concepto, monto: 0, detalle, tipo: 'INFO' });

  for (const d of [...e.dias].sort((a, b) => a.jornada.localeCompare(b.jornada))) {
    const f = d.jornada;
    if (d.estado === 'VACACIONES') { info(f, 'Vacaciones tomadas', 'Día de descanso pagado'); continue; }
    if (d.trabajadaMin > 0) {
      const notas = [d.tarifaEspecial ? `tarifa especial desde las ${aHoraTexto(d.tarifaEspecial.desdeMin)}` : d.recargo && d.recargo !== 1 ? `feriado ×${d.recargo}` : ''].filter(Boolean);
      ing(f, `${hm(d.trabajadaMin)} trabajadas`, pagoTrabajadoDia(d, vhExacto), notas.join(', ') || undefined);
    }
    if (d.extraMin > 0) {
      const t = d.descansoTrabajado ? `Descanso trabajado (${hm(d.extraMin)})` : `Horas extra (${hm(d.extraMin)})`;
      if (umbral !== null) ing(f, d.descansoTrabajado ? t : `Horas fuera del turno (${hm(d.extraMin)})`, pagoExtraDia(d, vhExacto, 1), 'A valor hora normal');
      else if (e.extrasAprobadas.has(f)) ing(f, t, pagoExtraDia(d, vhExacto, mult, tramoExtraDe(e)), tramoExtraDe(e) && d.extraMin > tramoExtraDe(e)!.desdeMin ? `Aprobadas (desde la hora ${tramoExtraDe(e)!.desdeMin / 60 + 1} a ×${tramoExtraDe(e)!.mult})` : 'Aprobadas');
      else info(f, t, 'Sin aprobar, no se paga');
    }
    const quitadaMin = x.extrasQuitadas?.get(f);
    if (quitadaMin) info(f, `Horas extra quitadas (${hm(quitadaMin)})`, 'No se pagan: las quitó el administrador');
    if (d.tardanzaMin > 0) {
      info(f, `Tardanza de ${d.tardanzaMin} min`, 'Esos minutos no se pagan');
      const p = penalidadTardanzaDia(d, vhExacto, e.penalidadTardanzaPct);
      if (p > 0) res(f, 'Penalidad por tardanza', p);
    }
    if (d.salidaAnticipadaMin > 0) info(f, `Salida ${d.salidaAnticipadaMin} min antes`, 'Ese tiempo no se paga');
  }
  const xp = extraPlanilla(e, vhExacto);
  const DIAS_ES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const MESES_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const dp = descansosPagadosPlanilla(e, vhExacto);
  for (const x of dp.dias) {
    const d = e.dias.find((y) => y.jornada === x.fecha)!;
    const trabajo = d.trabajadaMin + d.extraMin > 0;
    ing(x.fecha, `Descanso pagado · ${DIAS_ES[diaSemana(x.fecha)]} ${Number(x.fecha.slice(8, 10))} ${MESES_ES[Number(x.fecha.slice(5, 7)) - 1]} (${hm(x.min)})`, x.pago, `Descanso semanal pagado${trabajo ? ' · además trabajó ese día: sus horas se pagan aparte' : ''}`);
  }
  if (dp.fijo) ing(null, `Descanso pagado · ${dp.fijo.dias} ${dp.fijo.dias === 1 ? 'día' : 'días'} de ${dp.fijo.horas} h (${hm(dp.min)})`, dp.pago, 'Descanso fijo del período, se paga aunque no se haya trabajado');
  if (xp.recargo > 0) ing(null, `Recargo ${Math.round((mult - 1) * 100)}% por horas extra sobre ${umbral} h (${hm(xp.extraSobreUmbralMin)})`, xp.recargo, `Horas del período: ${hm(xp.horasPeriodoMin)}`);
  for (const v of x.vacacionesPagadas) ing(v.fecha, 'Vacaciones pagadas', v.monto, v.dias ? `${v.dias} días` : undefined);
  for (const p of x.propinas ?? []) ing(p.fecha, p.concepto, p.monto, p.detalle);
  for (const c of x.consumos) {
    const fecha = c.anterior ? null : c.fecha;
    const det = [c.pedido, c.anterior ? `consumo del ${c.fecha}` : ''].filter(Boolean).join(' · ') || undefined;
    if (c.cobrar) res(fecha, 'Consumo del personal', c.monto, det);
    else info(fecha, 'Consumo del personal', `${det ? det + ' · ' : ''}S/ ${c.monto.toFixed(2)}, no se cobra en este pago`);
  }
  for (const a of x.ajustes) {
    const det = a.motivo || undefined;
    if (a.tipo === 'BONO') ing(a.fecha, 'Bono', a.monto, det);
    else if (a.tipo === 'ADELANTO') res(a.fecha, 'Adelanto', a.monto, det);
    else res(a.fecha, a.etiqueta ? `Descuento: ${a.etiqueta}` : 'Descuento', a.monto, det);
  }
  for (const c of x.cuotas) res(null, `Cuota ${c.numero} de ${c.numCuotas} del préstamo`, c.monto);
  for (const r of x.recurrentes) (r.signo === 'BONO' ? ing : res)(null, r.nombre, r.monto, r.detalle);

  const dif = redondear2(neto - out.reduce((a, m) => a + m.monto, 0));
  if (dif !== 0) out.push({ fecha: null, concepto: 'Ajuste por redondeo', monto: dif, tipo: dif > 0 ? 'INGRESO' : 'RESTA' });
  return out;
}

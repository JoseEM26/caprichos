/**
 * AFP/ONP de la planilla mensual (funciones puras, sin BD). Misma fórmula de la plantilla de microempresa:
 * remuneración asegurable = lo ganado en el mes + asignación familiar; aporte, prima y comisión son % de esa base.
 * Los porcentajes son fracciones (0.10 = 10 %).
 */
const redondear2 = (n: number) => Math.round(n * 100) / 100;

export interface TasaAfp {
  codigo: string;
  nombre: string;
  aporte: number;
  comisionFlujo: number;
  comisionMixta: number;
  prima: number;
}

export interface ConfigAfp {
  comisionTipo: 'FLUJO' | 'MIXTA';
  asignacionFamiliar: number;
  afProrratear: boolean;
  /** Reemplazan a la tasa de la AFP (null = usar la tabla). */
  pctAporte: number | null;
  pctPrima: number | null;
  pctComision: number | null;
  /** Seguro del empleador: solo informativo. */
  sisPct: number;
}

export interface ResultadoAfp {
  codigo: string;
  nombre: string;
  /** Ganado del mes (sin asignación familiar). */
  ganado: number;
  asignacionFamiliar: number;
  asegurable: number;
  pctAporte: number;
  pctPrima: number;
  pctComision: number;
  aporte: number;
  prima: number;
  comision: number;
  /** Lo que se descuenta al trabajador y se deposita a la AFP/ONP. */
  total: number;
  /** Aporte del empleador al SIS (informativo; no se descuenta). */
  sisEmpleador: number;
}

/**
 * `proporcion` = qué parte del sueldo completo se ganó (0 a 1): prorratea la asignación familiar si `afProrratear`.
 * Con ganado ≤ 0 no se descuenta nada.
 */
export function calcularAfp(ganado: number, proporcion: number, tasa: TasaAfp, cfg: ConfigAfp): ResultadoAfp {
  const base = Math.max(0, ganado);
  const prop = Math.min(1, Math.max(0, proporcion));
  const af = base === 0 ? 0 : redondear2(cfg.afProrratear ? cfg.asignacionFamiliar * prop : cfg.asignacionFamiliar);
  const asegurable = redondear2(base + af);
  const pctAporte = cfg.pctAporte ?? tasa.aporte;
  const pctPrima = cfg.pctPrima ?? tasa.prima;
  const pctComision = cfg.pctComision ?? (cfg.comisionTipo === 'MIXTA' ? tasa.comisionMixta : tasa.comisionFlujo);
  const aporte = redondear2(asegurable * pctAporte);
  const prima = redondear2(asegurable * pctPrima);
  const comision = redondear2(asegurable * pctComision);
  return {
    codigo: tasa.codigo,
    nombre: tasa.nombre,
    ganado: redondear2(base),
    asignacionFamiliar: af,
    asegurable,
    pctAporte,
    pctPrima,
    pctComision,
    aporte,
    prima,
    comision,
    total: redondear2(aporte + prima + comision),
    sisEmpleador: redondear2(asegurable * cfg.sisPct),
  };
}

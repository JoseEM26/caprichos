import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class SueldoDto {
  @IsIn(['SEMANAL', 'MENSUAL']) modalidad!: 'SEMANAL' | 'MENSUAL';
  /** Monto de la modalidad elegida; el otro se calcula (semanal = mensual×12/52). */
  @Type(() => Number) @IsNumber() @Min(0) @Max(1_000_000) monto!: number;
  /** Desde qué día rige el cambio (hoy por defecto; no puede ser futuro). El historial se conserva. */
  @IsOptional() @Matches(FECHA) vigenteDesde?: string;
  /** Método del valor hora (defecto en persona nueva: DIAS_HORAS). */
  @IsOptional() @IsIn(['DIAS_HORAS', 'TARIFA_HORA', 'PROGRAMADAS']) metodo?: 'DIAS_HORAS' | 'TARIFA_HORA' | 'PROGRAMADAS';
  /** DIAS_HORAS: días del mes (defecto 24) y horas por día (defecto 9) de ESTA persona; null = el defecto general. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(31) diasMes?: number | null;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(24) horasDia?: number | null;
  /** Modo planilla: horas del período (semana o mes) desde las que hay hora extra; 1 a 744 con un decimal; null = quitar (regla de siempre). */
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 1 }) @Min(1) @Max(744) horasExtraDesde?: number | null;
  /** Modo planilla: días de la semana (0 = domingo a 6) que se pagan aunque no se trabajen; sin repetir; [] = ninguno. */
  @IsOptional() @IsArray() @ArrayMaxSize(7) @ArrayUnique() @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true }) descansosPagados?: number[];
  /** Modo planilla: descanso FIJO por período (como el Excel): N días × H horas, se paga aunque no se trabaje. Reemplaza a los días de la semana. null = quitar. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(31) descansoFijoDias?: number | null;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 1 }) @Min(0) @Max(24) descansoFijoHoras?: number | null;
  /** TARIFA_HORA: monto fijo por hora. */
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10_000) tarifaHora?: number | null;
  /** Dato personal de pago: solo ADMIN. */
  @IsOptional() @IsString() @MaxLength(20) pagoCelular?: string | null;
  @IsOptional() @IsIn(['YAPE', 'PLIN', 'TRANSFERENCIA', 'EFECTIVO', '']) pagoMedio?: string | null;
  /** Confirma que el cambio rige solo desde el período de hoy (el período anterior sin pagar sigue con la regla anterior). */
  @IsOptional() @IsBoolean() soloDesdeHoy?: boolean;
}

export class PlanillaFechaDto {
  /** Cualquier día del período; vacío = hoy. */
  @IsOptional() @Matches(FECHA) fecha?: string;
  /** Ids de consumos que pasan al siguiente período, separados por coma. */
  @IsOptional() @IsString() @MaxLength(2000) excluir?: string;
  /** Ids (coma) de cuotas de préstamo / descuentos recurrentes que no se cobran en este período. */
  @IsOptional() @IsString() @MaxLength(2000) omitirCuotas?: string;
  @IsOptional() @IsString() @MaxLength(2000) omitirRecurrentes?: string;
  /** Ids (coma) de consumos de períodos ANTERIORES que sí se cobran en este pago. */
  @IsOptional() @IsString() @MaxLength(2000) incluirAnteriores?: string;
  /** Vista de la lista: SEMANA (lunes a domingo) o MES (calendario). Vacío = el período de cada persona. */
  @IsOptional() @IsIn(['SEMANA', 'MES', 'RANGO']) modo?: 'SEMANA' | 'MES' | 'RANGO';
  /** Solo con modo RANGO: rango libre de fechas (máx. 93 días). */
  @IsOptional() @Matches(FECHA) desde?: string;
  @IsOptional() @Matches(FECHA) hasta?: string;
}

export class PagarPlanillaDto {
  @Type(() => Number) @IsInt() @Min(1) partyId!: number;
  @Matches(FECHA) fecha!: string;
  @IsOptional() @IsString({ each: true }) excluirConsumoIds?: string[];
  /** Cuotas de préstamo y descuentos recurrentes que NO se cobran en este pago. */
  @IsOptional() @IsString({ each: true }) omitirCuotaIds?: string[];
  @IsOptional() @IsString({ each: true }) omitirRecurrenteIds?: string[];
  /** Consumos de períodos anteriores que SÍ se cobran en este pago. */
  @IsOptional() @IsString({ each: true }) incluirConsumoIds?: string[];
  /** «Pagar igual» (solo ADMIN): motivo, mínimo 10 caracteres, para pagar con jornadas pendientes. */
  @IsOptional() @IsString() @MaxLength(300) pagarIgualMotivo?: string;
  /** Confirmó pagar sin descontar los créditos de períodos anteriores sin cobrar. */
  @IsOptional() @IsBoolean() sinDescontarAnteriores?: boolean;
  /** Pagar un período todavía en curso (solo ADMIN): motivo, mínimo 10 caracteres. */
  @IsOptional() @IsString() @MaxLength(300) pagarPeriodoEnCursoMotivo?: string;
}

export class ReabrirPlanillaDto {
  @IsString() @MinLength(10, { message: 'El motivo debe tener al menos 10 caracteres' }) @MaxLength(300) motivo!: string;
}

export class AjusteDto {
  @Type(() => Number) @IsInt() @Min(1) partyId!: number;
  @Matches(FECHA) fecha!: string;
  @Type(() => Number) @IsNumber() @Min(0.01) @Max(1_000_000) monto!: number;
  @IsString() @MinLength(3) @MaxLength(300) motivo!: string;
  /** Solo descuentos: CONSUMO | MERMA | DANO | PRESTAMO | NETFLIX | OTRO (defecto OTRO). */
  @IsOptional() @IsIn(['CONSUMO', 'MERMA', 'DANO', 'PRESTAMO', 'NETFLIX', 'OTRO']) categoria?: string;
}

export class PrestamoDto {
  @Type(() => Number) @IsInt() @Min(1) partyId!: number;
  @Type(() => Number) @IsNumber() @Min(0.01) @Max(1_000_000) monto!: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(120) numCuotas!: number;
  @IsIn(['SEMANAL', 'MENSUAL']) periodicidad!: 'SEMANAL' | 'MENSUAL';
  @IsOptional() @Matches(FECHA) fechaInicio?: string;
  @IsOptional() @IsString() @MaxLength(300) motivo?: string;
  /** Interés simple mensual en % (0–100). Vacío o 0 = sin intereses. */
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) interesPctMensual?: number;
}

export class RecurrenteDto {
  @Type(() => Number) @IsInt() @Min(1) partyId!: number;
  @IsIn(['NETFLIX', 'OTRO']) tipo!: 'NETFLIX' | 'OTRO';
  /** OTRO: obligatorio (concepto). NETFLIX: «Netflix». */
  @IsOptional() @IsString() @MaxLength(80) nombre?: string;
  /** Monto en S/ (o porcentaje si valorTipo = PORCENTAJE, máx. 100); vacío en NETFLIX = el valor semanal general de Configuración. */
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10_000) monto?: number;
  /** SEMANAL (defecto): cada semana. MENSUAL: cada mes. UNICA: una sola vez, en el período de `desde`. */
  @IsOptional() @IsIn(['SEMANAL', 'MENSUAL', 'UNICA']) periodicidad?: 'SEMANAL' | 'MENSUAL' | 'UNICA';
  /** DESCUENTO (defecto) o BONO (suma al neto). */
  @IsOptional() @IsIn(['DESCUENTO', 'BONO']) signo?: 'DESCUENTO' | 'BONO';
  /** MONTO fijo (defecto) o PORCENTAJE del sueldo. */
  @IsOptional() @IsIn(['MONTO', 'PORCENTAJE']) valorTipo?: 'MONTO' | 'PORCENTAJE';
  @IsOptional() @Matches(FECHA) desde?: string;
  /** Último día de vigencia (vacío = sin fin). */
  @IsOptional() @Matches(FECHA) hasta?: string;
}

export class RecurrenteEditarDto {
  /** Concepto del descuento (los de tipo OTRO). */
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) nombre?: string;
  @IsOptional() @IsIn(['SEMANAL', 'MENSUAL', 'UNICA']) periodicidad?: 'SEMANAL' | 'MENSUAL' | 'UNICA';
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10_000) monto?: number;
  @IsOptional() @IsIn(['MONTO', 'PORCENTAJE']) valorTipo?: 'MONTO' | 'PORCENTAJE';
  @IsOptional() @Matches(FECHA) desde?: string;
  /** '' = quitar la fecha de fin. */
  @IsOptional() @Matches(/^(\d{4}-\d{2}-\d{2})?$/) hasta?: string;
  /** false = no cobrar (activar / desactivar). */
  @IsOptional() @IsBoolean() activo?: boolean;
}

export class AnularAjusteDto {
  @IsString() @MinLength(3) @MaxLength(300) motivo!: string;
}

export class ExtraDto {
  @Type(() => Number) @IsInt() @Min(1) partyId!: number;
  @Matches(FECHA) jornada!: string;
  @IsBoolean() aprobada!: boolean;
}

export class SeleccionDto {
  @Type(() => Number) @IsInt() @Min(1) partyId!: number;
  @Matches(FECHA) fecha!: string;
  @IsIn(['CONSUMO_EXCLUIDO', 'CONSUMO_ANTERIOR_INCLUIDO', 'CUOTA_OMITIDA', 'RECURRENTE_OMITIDO']) tipo!: 'CONSUMO_EXCLUIDO' | 'CONSUMO_ANTERIOR_INCLUIDO' | 'CUOTA_OMITIDA' | 'RECURRENTE_OMITIDO';
  @IsString() @MinLength(1) @MaxLength(64) refId!: string;
  @IsBoolean() activo!: boolean;
}

export class VinculoDto {
  @IsIn(['PLANILLA', 'CONTRATO_TEMPORAL']) tipo!: 'PLANILLA' | 'CONTRATO_TEMPORAL';
  @Matches(FECHA) fechaIngreso!: string;
  /** Solo contrato temporal. */
  @IsOptional() @Matches(FECHA) fechaFin?: string | null;
  /** Solo planilla: 30 o 15 días al año (por defecto 30). */
  @IsOptional() @Type(() => Number) @IsIn([30, 15]) regimenVacaciones?: 30 | 15;
  @IsOptional() @IsString() @MaxLength(500) notas?: string;
}

export class VacacionMovimientoDto {
  @Type(() => Number) @IsInt() @Min(1) partyId!: number;
  @IsIn(['TOMADAS', 'PAGADAS', 'AJUSTE']) tipo!: 'TOMADAS' | 'PAGADAS' | 'AJUSTE';
  /** TOMADAS: inicio del rango. PAGADAS y AJUSTE: la fecha del movimiento (en PAGADAS fija el período de planilla). */
  @Matches(FECHA) desde!: string;
  /** Solo TOMADAS (fin del rango, inclusive). */
  @IsOptional() @Matches(FECHA) hasta?: string;
  /** PAGADAS (positivo) y AJUSTE (con signo). En TOMADAS se calcula con su horario. */
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-365) @Max(365) dias?: number;
  /** Solo PAGADAS. */
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.01) @Max(1_000_000) monto?: number;
  @IsOptional() @IsString() @MaxLength(300) motivo?: string;
}

/** Mi planilla: solo el período (cualquier día de él). Nunca acepta partyId: siempre es la cuenta del token. */
export class MiPlanillaDto {
  @IsOptional() @Matches(FECHA) periodo?: string;
}

/** Tarifa especial de una persona (crear: todos los campos de la regla; editar: solo lo que cambia). */
export class TarifaEspecialDto {
  /** Solo al crear: la persona. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) partyId?: number;
  /** 0 = domingo … 6 = sábado (igual que el horario). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(6) diaSemana?: number;
  /** Desde esta hora (HH:MM) del día, se paga a la tarifa especial. */
  @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) desdeHora?: string;
  /** Tarifa por hora en S/ (incluye gasolina, moto y servicio). */
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.01) @Max(10_000) tarifaHora?: number;
  @IsOptional() @Matches(FECHA) vigenteDesde?: string;
  /** Último día de vigencia ('' = sin fin). */
  @IsOptional() @Matches(/^(\d{4}-\d{2}-\d{2})?$/) vigenteHasta?: string;
  /** false = desactiva la regla (no se borra: queda en el historial). */
  @IsOptional() @IsBoolean() activa?: boolean;
  @IsOptional() @IsString() @MaxLength(200) nota?: string;
}

/** AFP/ONP de una persona (planilla mensual). codigo null = quitarla. Porcentajes como fracción: 0.10 = 10 %. */
export class AfpPersonaDto {
  @ValidateIf((_o, v) => v !== null) @IsString() @Matches(/^[A-Z]{3,12}$/) codigo!: string | null;
  @IsOptional() @IsIn(['FLUJO', 'MIXTA']) comisionTipo?: 'FLUJO' | 'MIXTA';
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100_000) asignacionFamiliar?: number;
  @IsOptional() @IsBoolean() afProrratear?: boolean;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsNumber() @Min(0) @Max(1) pctAporte?: number | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsNumber() @Min(0) @Max(1) pctPrima?: number | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsNumber() @Min(0) @Max(1) pctComision?: number | null;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1) sisPct?: number;
}

export class TasaAfpDto {
  @Type(() => Number) @IsNumber() @Min(0) @Max(1) aporte!: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(1) comisionFlujo!: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(1) comisionMixta!: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(1) prima!: number;
  @IsOptional() @IsBoolean() activo?: boolean;
}

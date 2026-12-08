import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  ValidateNested,
  IsBoolean,
  IsIn,
  IsISO8601,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { TIPOS_MARCA_QR, TipoMarca as TipoMarcaQr } from '@caprichos/compartido';
import { TIPOS_MARCA, TipoMarca } from '../asistencia.calculo';

/** Tipos aceptados al marcar: los nuevos y, por compatibilidad, los antiguos (se convierten a los nuevos). */
const TIPOS_AL_MARCAR = [...TIPOS_MARCA_QR, ...TIPOS_MARCA] as string[];

export class MarcarDto {
  /** Opcional: ENTRADA | SALIDA | ALMUERZO_SALIDA | ALMUERZO_VUELTA. Sin tipo, el servidor interpreta por orden y pares. */
  @IsOptional()
  @IsIn(TIPOS_AL_MARCAR, { message: 'Tipo de marca no válido' })
  tipo?: TipoMarcaQr | TipoMarca;

  /** Texto del QR escaneado (o vacío si se usa el código corto). */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  qr?: string;

  /** Código de 6 dígitos que muestra la pantalla, si la cámara no sirve. */
  @IsOptional()
  @IsString()
  @MaxLength(10)
  codigo?: string;

  // Decisión del dueño (16/11): el GPS no bloquea la marca (el QR prueba que está en el local). Se guarda si es válido.
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lng?: number;

  /** Precisión reportada por el GPS del celular, en metros. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  precision?: number;

  /** Selfie JPEG en base64 (con o sin prefijo data:). Opcional si la cámara no abrió (`sinSelfie`). */
  @IsOptional()
  @IsString()
  @MaxLength(400000)
  selfie?: string;

  /** La cámara del celular no abrió: se acepta la marca sin foto y queda A_REVISAR. */
  @IsOptional()
  @IsBoolean()
  sinSelfie?: boolean;

  /** Identificador aleatorio del navegador (se guarda como huella, nunca en claro). */
  @IsString()
  @MinLength(8)
  @MaxLength(80)
  dispositivo!: string;

  @IsOptional()
  @IsBoolean()
  consentimiento?: boolean;
}

/** Marca manual (sin QR ni selfie): solo GPS. Queda A_REVISAR para el admin. */
export class MarcarManualDto {
  /** Opcional: ENTRADA | SALIDA | ALMUERZO_SALIDA | ALMUERZO_VUELTA. */
  @IsOptional() @IsIn(TIPOS_AL_MARCAR, { message: 'Tipo de marca no válido' })
  tipo?: TipoMarcaQr | TipoMarca;

  @IsOptional() @Type(() => Number) @IsNumber() lat?: number;
  @IsOptional() @Type(() => Number) @IsNumber() lng?: number;
  @IsOptional() @Type(() => Number) @IsNumber() precision?: number;

  @IsOptional() @IsBoolean() consentimiento?: boolean;
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class ConfigurarAsistenciaDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(3) @Max(100) radioM?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(60) toleranciaMin?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(500) tardanzaPenalidadPct?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(5) multiplicadorExtra?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(5) multiplicadorExtra35?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(12) extra35DesdeHoras?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1000) netflixSemanal?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(31) diasMesDefecto?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(24) horasDiaDefecto?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(7) @Max(3650) retencionDias?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(30) dobleMarcaMin?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(31) solicitudDiasMax?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(100) precisionMaxM?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90) localLat?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180) localLng?: number;
}

export class CorregirMarcaDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  partyId!: number;

  @Matches(FECHA, { message: 'La jornada debe ser AAAA-MM-DD' })
  jornada!: string;

  @IsIn(TIPOS_MARCA as unknown as string[], { message: 'Tipo de marca no válido' })
  tipo!: TipoMarca;

  /** Fecha y hora real de la marca (ISO 8601). Debe caer en la jornada indicada. */
  @IsString()
  @MaxLength(40)
  momento!: string;

  @IsString()
  @MinLength(10, { message: 'El motivo debe tener al menos 10 caracteres' })
  @MaxLength(300)
  motivo!: string;
}

export class ReporteMesDto {
  @Type(() => Number) @IsInt() @Min(2020) @Max(2100) anio!: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(12) mes!: number;
  @IsOptional() @IsIn(['json', 'csv']) formato?: 'json' | 'csv';
}

export class ListarMarcasDto {
  @IsOptional() @Matches(FECHA) desde?: string;
  @IsOptional() @Matches(FECHA) hasta?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) partyId?: number;
}

export class MiHistorialDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(62) dias?: number;
}

export class RevisarMarcaDto {
  @IsString()
  @MinLength(10, { message: 'El motivo debe tener al menos 10 caracteres' })
  @MaxLength(300)
  motivo!: string;
}

export class CronogramaDto {
  @Matches(FECHA, { message: 'La fecha inicial debe ser AAAA-MM-DD' }) desde!: string;
  @Matches(FECHA, { message: 'La fecha final debe ser AAAA-MM-DD' }) hasta!: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) partyId?: number;
  @IsOptional() @IsString() @MaxLength(30) rol?: string;
}

export class ReasignarMarcaDto {
  @IsIn(TIPOS_MARCA as unknown as string[], { message: 'Tipo de marca no válido' })
  tipo!: TipoMarca;

  @IsString()
  @MinLength(10, { message: 'El motivo debe tener al menos 10 caracteres' })
  @MaxLength(300)
  motivo!: string;
}

/** El admin fija el ingreso y/o la salida de un día (aunque no haya marcado): anula las marcas vigentes de ese rol y crea las correcciones. */
export class AjustarDiaDto {
  @Type(() => Number) @IsInt() @Min(1) partyId!: number;
  @Matches(FECHA, { message: 'La jornada debe ser AAAA-MM-DD' }) jornada!: string;
  /** Hora de ingreso (ISO 8601). Opcional si solo se corrige la salida. */
  @IsOptional() @IsISO8601({}, { message: 'La hora de ingreso no es válida' }) entrada?: string;
  @IsOptional() @IsISO8601({}, { message: 'La hora de salida no es válida' }) salida?: string;
  @IsString()
  @MinLength(10, { message: 'El motivo debe tener al menos 10 caracteres' })
  @MaxLength(300)
  motivo!: string;
}

/** El admin elige la marca que cuenta como ENTRADA y la que cuenta como SALIDA de un día con varias marcas. */
export class ResolverMarcasDto {
  @Type(() => Number) @IsInt() @Min(1) partyId!: number;
  @Matches(FECHA, { message: 'La jornada debe ser AAAA-MM-DD' }) jornada!: string;
  @Type(() => Number) @IsInt() @Min(1) entradaMarcaId!: number;
  @Type(() => Number) @IsInt() @Min(1) salidaMarcaId!: number;
  /** Qué pasa con las demás: IGNORAR (no cuentan) o BREAK (las dos del medio son salida y regreso del break). */
  @IsIn(['IGNORAR', 'BREAK'], { message: 'Indica qué hacer con las demás marcas' }) otras!: 'IGNORAR' | 'BREAK';
  @IsString()
  @MinLength(10, { message: 'El motivo debe tener al menos 10 caracteres' })
  @MaxLength(300)
  motivo!: string;
}

export class CambiarHoraMarcaDto {
  @IsISO8601({}, { message: 'La hora no es válida' })
  momento!: string;

  /** Rol que la marca tiene hoy (si no viene, el de la marca original). */
  @IsOptional()
  @IsIn(TIPOS_MARCA as unknown as string[], { message: 'Tipo de marca no válido' })
  tipo?: TipoMarca;

  @IsString()
  @MinLength(10, { message: 'El motivo debe tener al menos 10 caracteres' })
  @MaxLength(300)
  motivo!: string;
}

export class ItemSolicitudDto {
  @IsIn(TIPOS_MARCA as unknown as string[], { message: 'Tipo de marca no válido' })
  tipo!: TipoMarca;

  /** Hora real de Lima «HH:MM». */
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'La hora debe ser HH:MM' })
  hora!: string;

  /** Justificar una tardanza: id de la marca propia cuya hora se reemplaza al aprobar (la original queda anulada en el historial). */
  @IsOptional() @IsInt()
  reemplazaMarcaId?: number;
}

export class CrearSolicitudDto {
  @Matches(FECHA, { message: 'La jornada debe ser AAAA-MM-DD' })
  jornada!: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(8) @ValidateNested({ each: true }) @Type(() => ItemSolicitudDto)
  items!: ItemSolicitudDto[];

  @IsString()
  @MinLength(5, { message: 'El motivo debe tener al menos 5 caracteres' })
  @MaxLength(300)
  motivo!: string;
}

export class ResolverSolicitudDto {
  @IsOptional() @IsString() @MaxLength(300) nota?: string;
}

export class RechazarSolicitudDto {
  @IsString()
  @MinLength(5, { message: 'Escribe el motivo del rechazo (mínimo 5 caracteres)' })
  @MaxLength(300)
  motivo!: string;
}

export class ItemLoteDto {
  @IsIn(['MARCA', 'SOLICITUD']) tipo!: 'MARCA' | 'SOLICITUD';
  @Type(() => Number) @IsInt() @Min(1) id!: number;
}

export class LoteDto {
  @IsIn(['APROBAR', 'RECHAZAR']) accion!: 'APROBAR' | 'RECHAZAR';
  /** Un solo motivo para todas (obligatorio al rechazar). */
  @IsOptional() @IsString() @MaxLength(300) motivo?: string;
  @IsOptional() @IsString() @MaxLength(300) nota?: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => ItemLoteDto)
  items!: ItemLoteDto[];
}

export class AprobarSimplesDto {
  @Type(() => Number) @IsInt() @Min(1) partyId!: number;
  @Matches(FECHA) desde!: string;
  @Matches(FECHA) hasta!: string;
}

/** Calendario propio: rango opcional (por defecto el mes actual). Cualquier partyId que llegue se ignora. */
export class MiCalendarioDto {
  @IsOptional() @Matches(FECHA, { message: 'La fecha inicial debe ser AAAA-MM-DD' }) desde?: string;
  @IsOptional() @Matches(FECHA, { message: 'La fecha final debe ser AAAA-MM-DD' }) hasta?: string;
}

export class CalendarioDto {
  @Matches(FECHA, { message: 'La fecha inicial debe ser AAAA-MM-DD' }) desde!: string;
  @Matches(FECHA, { message: 'La fecha final debe ser AAAA-MM-DD' }) hasta!: string;
}

export class CalendarioFilasDto extends CalendarioDto {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  /** Lista separada por comas. */
  @IsOptional() @IsString() @MaxLength(200) estado?: string;
  @IsOptional() @IsString() @MaxLength(200) rol?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) partyId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pagina?: number;
  /** Número hasta 500, o «todas» (tope 2000). */
  @IsOptional() @IsString() @MaxLength(10) limite?: string;
}

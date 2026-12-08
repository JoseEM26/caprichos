import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export class BonoNivelDto {
  @IsString() @MinLength(1) @MaxLength(40) nombre!: string;
  @Type(() => Number) @IsNumber() @Min(1) @Max(1_000_000) ventaMinima!: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(1_000_000) bono!: number;
}

export class BonoEscalaDto {
  @IsString() @MinLength(2) @MaxLength(60) nombre!: string;
  @IsArray() @ArrayMaxSize(7) @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true }) diasSemana!: number[];
  @IsArray() @ArrayMaxSize(366) @Matches(/^\d{4}-\d{2}-\d{2}$/, { each: true }) fechas!: string[];
  @IsOptional() @IsBoolean() activo?: boolean;
  @IsArray() @ArrayMaxSize(3) @ValidateNested({ each: true }) @Type(() => BonoNivelDto) niveles!: BonoNivelDto[];
}

export class BonoDiaQueryDto {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) fecha?: string;
}

export class BonoDiasQueryDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) desde!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) hasta!: string;
}

export class BonoForzarDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) fecha!: string;
  @IsString() @MinLength(10) @MaxLength(300) motivo!: string;
}

export class BonoModoDto {
  @IsIn(['APAGADO', 'SIMULADO', 'PRENDIDO']) modo!: 'APAGADO' | 'SIMULADO' | 'PRENDIDO';
}

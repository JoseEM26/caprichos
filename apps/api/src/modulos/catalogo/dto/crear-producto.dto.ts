import {
  ArrayMaxSize,
  Length,
  Matches,
  IsInt,
  IsArray,
  MaxLength,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { normalizarAlergenos } from '../alergenos.util';

export class TamanoProductoInputDto {
  @IsNotEmpty({ message: 'El ID del valor de tamaño es requerido' })
  tamanoValorId!: string | number;

  @IsNumber({}, { message: 'El precio del tamaño debe ser un número' })
  @Min(0, { message: 'El precio del tamaño debe ser mayor o igual a 0' })
  precio!: number;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  /** Unidades que lleva el tamaño (entero ≥ 1): Unidad=1, 1/2 docena=6, Docena=12. Sin valor: 1 al crear, sin cambio al editar. */
  @IsOptional()
  @IsInt({ message: 'Las unidades del tamaño deben ser un entero' })
  @Min(1, { message: 'Las unidades del tamaño deben ser al menos 1' })
  unidades?: number;

  /** Foto propia del tamaño (archivo ya subido); null la quita. */
  @IsOptional()
  fotoArchivoId?: string | number | null;
}

export class GrupoProductoInputDto {
  @IsNotEmpty({ message: 'El ID del grupo es requerido' })
  grupoId!: string | number;

  @IsOptional()
  @IsNumber()
  orden?: number;
}

export class CrearProductoDto {
  @IsString({ message: 'El nombre debe ser un texto' })
  @IsNotEmpty({ message: 'El nombre es requerido' })
  nombre!: string;

  @IsNotEmpty({ message: 'La categoría es requerida' })
  categoriaId!: string | number;

  @IsOptional()
  @IsString({ message: 'La descripción debe ser un texto' })
  descripcion?: string;

  @IsNumber({}, { message: 'El precio debe ser un número' })
  @Min(0, { message: 'El precio debe ser mayor o igual a 0' })
  precio!: number;

  @IsOptional()
  fotoArchivoId?: string | number | null;

  @IsOptional()
  @IsNumber({}, { message: 'El orden debe ser un número' })
  orden?: number;

  @IsOptional()
  @IsBoolean()
  noSumaBeneficios?: boolean;

  /** Cocina: resaltar la opción menos pedida (30 días) de cada grupo de este producto. */
  @IsOptional()
  @IsBoolean()
  resaltarOpcionMenosPedida?: boolean;

  /** Controla el stock de este producto (donas, galletas), aunque «Control de almacén» de insumos esté apagado. */
  @IsOptional()
  @IsBoolean()
  controlaStock?: boolean;

  /** «Stock compartido entre sabores»: un solo conteo para todos los sabores (solo con sabores y controla stock). */
  @IsOptional()
  @IsBoolean()
  stockCompartidoSabores?: boolean;

  /** «Alcanza para»: texto corto, p. ej. «8 a 10 personas». */
  @IsOptional()
  @IsString({ message: 'Alcanza para debe ser un texto' })
  @MaxLength(60, { message: 'Alcanza para admite hasta 60 caracteres' })
  porciones?: string;

  @IsOptional()
  @IsArray({ message: 'Los alérgenos deben ser una lista' })
  @Transform(({ value }) => normalizarAlergenos(value))
  @ArrayMaxSize(20, { message: 'Máximo 20 alérgenos' })
  @IsString({ each: true, message: 'Cada alérgeno debe ser texto' })
  @Length(1, 30, { each: true, message: 'Cada alérgeno debe tener entre 1 y 30 caracteres' })
  @Matches(/^[\p{L}]+(?:[ -][\p{L}]+)*$/u, { each: true, message: 'Alérgeno: solo letras, espacios y guiones' })
  alergenos?: string[];

  /** El admin revisó la lista de alérgenos de este producto. */
  @IsOptional()
  @IsBoolean()
  alergenosConfirmados?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TamanoProductoInputDto)
  tamanos?: TamanoProductoInputDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GrupoProductoInputDto)
  grupos?: GrupoProductoInputDto[];

  /** Carta: mostrar la foto de cada sabor / de cada tamaño. */
  @IsOptional()
  @IsBoolean()
  mostrarImagenesSabores?: boolean;

  @IsOptional()
  @IsBoolean()
  mostrarImagenesTamanos?: boolean;

  /** Cada sabor es su nombre o `{ nombre, fotoArchivoId }` (archivo ya subido: no depende del producto). */
  @IsOptional()
  @IsArray()
  sabores?: Array<string | { nombre: string; fotoArchivoId?: string | number | null }>;
}

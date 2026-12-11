import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CrearCategoriaDto {
  @IsString({ message: 'El nombre de la categoría debe ser texto' })
  @IsNotEmpty({ message: 'El nombre de la categoría es requerido' })
  nombre!: string;

  /** Opcional: una categoría que no entra en cocina (venta directa) no manda área; el servicio usa la primera activa. */
  @IsOptional()
  areaId?: string | number;

  @IsOptional()
  @IsInt({ message: 'El orden debe ser un entero' })
  orden?: number;

  @IsOptional()
  @IsBoolean()
  llevaOpciones?: boolean;

  @IsOptional()
  @IsBoolean()
  oculta?: boolean;

  @IsOptional()
  @IsBoolean()
  entraCocina?: boolean;
}

export class ActualizarCategoriaDto {
  @IsOptional()
  @IsString({ message: 'El nombre de la categoría debe ser texto' })
  nombre?: string;

  @IsOptional()
  areaId?: string | number;

  @IsOptional()
  @IsInt({ message: 'El orden debe ser un entero' })
  orden?: number;

  @IsOptional()
  @IsBoolean()
  llevaOpciones?: boolean;

  @IsOptional()
  @IsBoolean()
  oculta?: boolean;

  @IsOptional()
  @IsBoolean()
  entraCocina?: boolean;
}

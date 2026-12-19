import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  Validate,
  ValidateNested,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ name: 'esDescuentoValorValido', async: false })
export class EsDescuentoValorValidoConstraint implements ValidatorConstraintInterface {
  validate(valor: any, args: ValidationArguments) {
    if (valor === undefined || valor === null) return true;
    if (typeof valor !== 'number' || isNaN(valor)) return false;
    const objeto = args.object as any;
    const tipo = objeto.descuentoTipo;
    if (tipo === 'PORCENTAJE') {
      return valor >= 1 && valor <= 100;
    }
    if (tipo === 'MONTO' || tipo === 'MONTO_FIJO') {
      return valor > 0 && valor <= 9999.99;
    }
    return valor > 0;
  }

  defaultMessage(args: ValidationArguments) {
    const objeto = args.object as any;
    const tipo = objeto.descuentoTipo;
    if (tipo === 'PORCENTAJE') {
      return 'El porcentaje de descuento debe estar entre 1 y 100';
    }
    if (tipo === 'MONTO' || tipo === 'MONTO_FIJO') {
      return 'El monto de descuento debe ser mayor que 0 y máximo 9999.99';
    }
    return 'El valor del descuento debe ser mayor a 0';
  }
}

export class ComboPrecioDto {
  @IsOptional()
  tamanoValorId?: string | number;

  @IsOptional()
  @IsString()
  tamanoNombre?: string;

  @IsNumber({}, { message: 'El precio debe ser un número válido' })
  @Min(0, { message: 'El precio debe ser mayor o igual a 0' })
  precio!: number;

  /** Descripción propia del tamaño; vacío = se usa la del combo. */
  @IsOptional()
  @IsString()
  descripcion?: string | null;

  /** Foto propia del tamaño (archivo ya subido); null = la del combo. */
  @IsOptional()
  fotoArchivoId?: string | number | null;
}

/** Cupos por producto: { "<productoId>": entero de 1 a `cantidad` } (la pertenencia a la parte la valida el servicio). */
@ValidatorConstraint({ name: 'cuposProductoValidos', async: false })
export class CuposProductoValidosConstraint implements ValidatorConstraintInterface {
  validate(valor: unknown, args: ValidationArguments): boolean {
    if (valor === null || valor === undefined) return true;
    if (typeof valor !== 'object' || Array.isArray(valor)) return false;
    // Un cupo cabe si alguno de los tamaños lo permite: sirve la mayor cantidad entre la base y la de cada tamaño
    const o = args.object as { cantidad?: number; cantidadPorTamano?: Record<string, number> | null };
    const max = Math.max(Number(o.cantidad) || 1, ...Object.values(o.cantidadPorTamano ?? {}).map(Number).filter(Number.isFinite));
    return Object.entries(valor as Record<string, unknown>).every(
      ([id, n]) => /^\d+$/.test(id) && Number.isInteger(n) && (n as number) >= 1 && (n as number) <= max,
    );
  }
  defaultMessage(): string {
    return 'cuposProducto debe ser { productoId: entero de 1 a la cantidad de la parte }';
  }
}

@ValidatorConstraint({ name: 'cantidadPorTamanoValida', async: false })
export class CantidadPorTamanoValidaConstraint implements ValidatorConstraintInterface {
  validate(valor: unknown): boolean {
    if (valor === null || valor === undefined) return true;
    if (typeof valor !== 'object' || Array.isArray(valor)) return false;
    return Object.entries(valor as Record<string, unknown>).every(([id, n]) => /^\d+$/.test(id) && Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 99);
  }
  defaultMessage(): string {
    return 'cantidadPorTamano debe ser { tamanoValorId: entero de 0 a 99 } (0 = la parte no va en ese tamaño)';
  }
}

export class ComboParteDto {
  @IsOptional()
  @IsString()
  nombre?: string;

  @IsOptional()
  @IsString()
  tipoParte?: string;

  @IsIn(['A_ELECCION', 'UNA_DE', 'FIJO'], { message: 'Tipo de parte no válido' })
  tipo!: 'A_ELECCION' | 'UNA_DE' | 'FIJO';

  @IsInt({ message: 'La cantidad debe ser un entero' })
  @Min(1, { message: 'La cantidad debe ser al menos 1' })
  cantidad!: number;

  @IsOptional()
  @IsInt()
  orden?: number;

  @IsOptional()
  @IsArray({ message: 'categorias debe ser un arreglo' })
  categorias?: (string | number)[];

  @IsOptional()
  @IsArray({ message: 'productos debe ser un arreglo' })
  productos?: (string | number)[];

  /** Alternativas en orden («si no hay stock, elige»): producto, cantidad y tamaño (null = vale para todos). Sin repetir ni ser producto de la parte. */
  @IsOptional()
  @IsArray({ message: 'alternativas debe ser un arreglo' })
  alternativas?: { productoId: string | number; cantidad?: number; tamanoValorId?: string | number | null; tamanoNombre?: string | null }[];

  /** Tamaño (producto_tamano) de la parte FIJO de un producto. Null o vacío = sin tamaño. */
  @IsOptional()
  tamanoId?: string | number | null;

  /** Paquetes (complemento a elegir): las partes con el mismo grupo se agrupan por nombre de paquete y el cliente elige UNO. Ambos o ninguno. */
  @IsOptional()
  @IsString()
  paqueteGrupo?: string | null;

  @IsOptional()
  @IsString()
  paqueteNombre?: string | null;

  /** Sabores permitidos en la parte (ids de sabor); vacío = todos. */
  @IsOptional()
  @IsArray({ message: 'saboresIds debe ser un arreglo' })
  saboresIds?: (string | number)[];

  /** Productos que no entran en la parte aunque su categoría sí. */
  @IsOptional()
  @IsArray({ message: 'productosExcluidos debe ser un arreglo' })
  productosExcluidos?: (string | number)[];

  /** Solo A_ELECCION: lugares que ocupa cada producto; lo no listado vale 1. */
  @IsOptional()
  @Validate(CuposProductoValidosConstraint)
  cuposProducto?: Record<string, number> | null;

  /** Parte FIJO opcional (el cliente puede quitarla o pedir extras). */
  @IsOptional()
  @IsBoolean()
  opcional?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0, { message: 'El mínimo no puede ser negativo' })
  cantidadMin?: number;

  @IsOptional()
  @IsInt()
  @Min(1, { message: 'El máximo debe ser al menos 1' })
  cantidadMax?: number | null;

  @IsOptional()
  @IsBoolean()
  incluidaPorDefecto?: boolean;

  @IsOptional()
  @IsNumber({}, { message: 'El precio del extra debe ser un número' })
  @Min(0, { message: 'El precio del extra no puede ser negativo' })
  precioExtra?: number | null;

  /** Carta: mostrar la foto de cada elegible de la parte. */
  @IsOptional()
  @IsBoolean()
  mostrarImagenes?: boolean;

  /** Cantidad propia por tamaño del combo: { tamanoValorId: cantidad }. Lo no listado usa `cantidad`. */
  @IsOptional()
  @Validate(CantidadPorTamanoValidaConstraint)
  cantidadPorTamano?: Record<string, number> | null;
}

export class CrearOfertaDto {
  @IsIn(['COMBO', 'LLEVA_PAGA', 'DESCUENTO', 'DESCUENTO_AUTOMATICO', 'ENVIO_GRATIS', 'REGALO'], { message: 'Tipo de oferta no válido' })
  tipo!: 'COMBO' | 'LLEVA_PAGA' | 'DESCUENTO' | 'DESCUENTO_AUTOMATICO' | 'ENVIO_GRATIS' | 'REGALO';

  @IsString({ message: 'El nombre debe ser un texto' })
  @IsNotEmpty({ message: 'El nombre es obligatorio' })
  nombre!: string;

  @IsOptional()
  @IsString()
  descripcion?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  lleva?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  paga?: number;

  @IsOptional()
  @IsArray()
  alcanceCategoriaIds?: (string | number)[] | null;

  @IsOptional()
  alcanceCategoriaId?: string | number | null;

  @IsOptional()
  alcanceProductoId?: string | number | null;

  @IsOptional()
  @IsIn(['PORCENTAJE', 'MONTO', 'MONTO_FIJO'], { message: 'descuentoTipo debe ser PORCENTAJE o MONTO' })
  descuentoTipo?: 'PORCENTAJE' | 'MONTO' | 'MONTO_FIJO';

  @IsOptional()
  @IsNumber({}, { message: 'descuentoValor debe ser un número' })
  @Validate(EsDescuentoValorValidoConstraint)
  descuentoValor?: number;

  @IsOptional()
  @IsNumber({}, { message: 'compraMinima debe ser un número' })
  @Min(0, { message: 'La compra mínima debe ser mayor o igual a 0' })
  compraMinima?: number;

  @IsOptional()
  @IsArray({ message: 'dias debe ser un arreglo de números (1..7)' })
  dias?: number[];

  @IsOptional()
  @IsArray()
  diasSemana?: number[];

  @IsOptional()
  @IsString()
  horaDesde?: string;

  @IsOptional()
  @IsString()
  horaInicio?: string;

  @IsOptional()
  @IsString()
  horaHasta?: string;

  @IsOptional()
  @IsString()
  horaFin?: string;

  @IsOptional()
  @IsString()
  fechaDesde?: string;

  @IsOptional()
  @IsString()
  fechaInicio?: string;

  @IsOptional()
  @IsString()
  fechaHasta?: string;

  @IsOptional()
  @IsString()
  fechaFin?: string;

  @IsOptional()
  @IsArray()
  canales?: string[];

  /** Medios de pago con los que vale (solo Descuento y Lleva y paga); vacío = cualquier medio */
  @IsOptional()
  @IsArray()
  @IsIn(['EFECTIVO', 'YAPE', 'PLIN', 'TARJETA', 'TRANSFERENCIA', 'PAGO_EN_LINEA'], { each: true, message: 'Medio de pago no válido' })
  mediosPago?: string[];

  /** Tipos de pedido donde vale; vacío = todos */
  @IsOptional()
  @IsArray()
  @IsIn(['COMER_LOCAL', 'LLEVAR', 'RECOGER', 'DELIVERY'], { each: true, message: 'Modalidad no válida' })
  modalidades?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  limiteUsos?: number;

  /** REGALO: productos que se regalan (si hay varios, el cliente elige uno) */
  @IsOptional()
  @IsArray({ message: 'regaloProductoIds debe ser un arreglo' })
  regaloProductoIds?: (string | number)[];

  /** REGALO: categorías de las que el cliente elige un producto (se suman a los productos sueltos) */
  @IsOptional()
  @IsArray({ message: 'regaloCategoriaIds debe ser un arreglo' })
  regaloCategoriaIds?: (string | number)[];

  /** REGALO: tamaño exigido del producto alcance (id del valor de tamaño; null = cualquiera). Requiere alcanceProductoId */
  @IsOptional()
  alcanceTamanoValorId?: string | number | null;

  /** REGALO: si es true, el regalo y el envío solo se dan cuando el cliente pide la promo como línea marcada (ofertaId) */
  @IsOptional()
  @IsBoolean({ message: 'independiente debe ser verdadero o falso' })
  independiente?: boolean;

  /** REGALO: presentación del regalo (id del valor de tamaño; null = la más pequeña) */
  @IsOptional()
  regaloTamanoValorId?: string | number | null;

  /** REGALO: si es true, el cliente elige cualquier presentación del regalo (sin costo) */
  @IsOptional()
  @IsBoolean({ message: 'regaloTamanoLibre debe ser verdadero o falso' })
  regaloTamanoLibre?: boolean;

  /** REGALO: unidades que se regalan (por defecto 1) */
  @IsOptional()
  @IsInt({ message: 'regaloCantidad debe ser un entero' })
  @Min(1, { message: 'regaloCantidad debe ser al menos 1' })
  regaloCantidad?: number;

  /** COMBO o REGALO: con delivery, el envío queda en S/ 0 */
  @IsOptional()
  @IsBoolean()
  incluyeEnvioGratis?: boolean;

  @IsOptional()
  @IsBoolean()
  noSumaBeneficios?: boolean;

  @IsOptional()
  @IsBoolean()
  mostrarEnSaludoBot?: boolean;

  @IsOptional()
  @IsBoolean()
  soloPrimeraCompra?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  orden?: number;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @IsOptional()
  imagenArchivoId?: string | number | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ComboPrecioDto)
  tamanos?: ComboPrecioDto[];

  @IsOptional()
  @IsArray()
  combosPrecios?: any[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ComboParteDto)
  partes?: ComboParteDto[];

  @IsOptional()
  @IsArray()
  combosPartes?: any[];
}

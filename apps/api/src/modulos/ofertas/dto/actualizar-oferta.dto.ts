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
} from 'class-validator';
import { ComboParteDto, ComboPrecioDto, EsDescuentoValorValidoConstraint } from './crear-oferta.dto';

export class ActualizarOfertaDto {
  @IsOptional()
  @IsIn(['COMBO', 'LLEVA_PAGA', 'DESCUENTO', 'DESCUENTO_AUTOMATICO', 'ENVIO_GRATIS', 'REGALO'], { message: 'Tipo de oferta no válido' })
  tipo?: 'COMBO' | 'LLEVA_PAGA' | 'DESCUENTO' | 'DESCUENTO_AUTOMATICO' | 'ENVIO_GRATIS' | 'REGALO';

  @IsOptional()
  @IsString({ message: 'El nombre debe ser un texto' })
  @IsNotEmpty({ message: 'El nombre no puede estar vacío' })
  nombre?: string;

  @IsOptional()
  @IsString()
  descripcion?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  lleva?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  paga?: number | null;

  @IsOptional()
  @IsArray()
  alcanceCategoriaIds?: (string | number)[] | null;

  @IsOptional()
  alcanceCategoriaId?: string | number | null;

  @IsOptional()
  alcanceProductoId?: string | number | null;

  @IsOptional()
  @IsIn(['PORCENTAJE', 'MONTO', 'MONTO_FIJO'], { message: 'descuentoTipo debe ser PORCENTAJE o MONTO' })
  descuentoTipo?: 'PORCENTAJE' | 'MONTO' | 'MONTO_FIJO' | null;

  @IsOptional()
  @IsNumber({}, { message: 'descuentoValor debe ser un número' })
  @Validate(EsDescuentoValorValidoConstraint)
  descuentoValor?: number | null;

  @IsOptional()
  @IsNumber({}, { message: 'compraMinima debe ser un número' })
  @Min(0, { message: 'La compra mínima debe ser mayor o igual a 0' })
  compraMinima?: number | null;

  @IsOptional()
  @IsArray({ message: 'dias debe ser un arreglo de números (1..7)' })
  dias?: number[] | null;

  @IsOptional()
  @IsArray()
  diasSemana?: number[] | null;

  @IsOptional()
  @IsString()
  horaDesde?: string | null;

  @IsOptional()
  @IsString()
  horaInicio?: string | null;

  @IsOptional()
  @IsString()
  horaHasta?: string | null;

  @IsOptional()
  @IsString()
  horaFin?: string | null;

  @IsOptional()
  @IsString()
  fechaDesde?: string | null;

  @IsOptional()
  @IsString()
  fechaInicio?: string | null;

  @IsOptional()
  @IsString()
  fechaHasta?: string | null;

  @IsOptional()
  @IsString()
  fechaFin?: string | null;

  @IsOptional()
  @IsArray()
  canales?: string[] | null;

  /** Medios de pago con los que vale (solo Descuento y Lleva y paga); vacío = cualquier medio */
  @IsOptional()
  @IsArray()
  @IsIn(['EFECTIVO', 'YAPE', 'PLIN', 'TARJETA', 'TRANSFERENCIA', 'PAGO_EN_LINEA'], { each: true, message: 'Medio de pago no válido' })
  mediosPago?: string[] | null;

  /** Tipos de pedido donde vale; vacío = todos */
  @IsOptional()
  @IsArray()
  @IsIn(['COMER_LOCAL', 'LLEVAR', 'RECOGER', 'DELIVERY'], { each: true, message: 'Modalidad no válida' })
  modalidades?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  limiteUsos?: number | null;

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

  /** Mostrar u ocultar en la carta virtual (no cambia el descuento ni `activo`). */
  @IsOptional()
  @IsBoolean()
  visibleCarta?: boolean;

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

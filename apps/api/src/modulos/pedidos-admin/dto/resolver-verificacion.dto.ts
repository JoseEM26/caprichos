import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const ACCIONES_VERIFICACION = ['CONFIRMAR', 'CORREGIR', 'RECHAZAR'] as const;
export type AccionVerificacion = (typeof ACCIONES_VERIFICACION)[number];

/** Resolver una alerta «VERIFICAR COBRO». CONFIRMAR pide nota (n.º de lote u operación); CORREGIR pide el medio real. */
export class ResolverVerificacionDto {
  @IsIn(ACCIONES_VERIFICACION as unknown as string[], { message: 'La acción debe ser CONFIRMAR, CORREGIR o RECHAZAR' })
  accion!: AccionVerificacion;

  @IsOptional()
  @IsString()
  @MaxLength(160, { message: 'La nota admite hasta 160 caracteres' })
  nota?: string;

  @IsOptional()
  @IsIn(['EFECTIVO', 'YAPE', 'PLIN', 'TRANSFERENCIA', 'TARJETA'], { message: 'Medio de pago no válido' })
  medioReal?: string;
}

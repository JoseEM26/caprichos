import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, Matches } from 'class-validator';

/** Entregar varios pedidos de una cuenta de una vez (POST /admin/pedidos/entregar-lote). IDs numéricos en texto. */
export class EntregarLoteDto {
  @IsArray({ message: 'ids debe ser una lista' })
  @ArrayMinSize(1, { message: 'Indica al menos un pedido' })
  @ArrayMaxSize(20, { message: 'Como máximo 20 pedidos por lote' })
  @IsString({ each: true })
  @Matches(/^\d+$/, { each: true, message: 'Cada id debe ser numérico' })
  ids!: string[];
}

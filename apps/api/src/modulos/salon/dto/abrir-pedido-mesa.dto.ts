import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import {
  CargoLibreDto,
  ComprobantePedidoDto,
  LineaPedidoDto,
  PagoPersonalDto,
  PagoPedidoDto,
} from '../../pedidos/dto/crear-pedido.dto';

/**
 * Cliente de un pedido de mesa: el nombre es obligatorio (sin cuenta) y el teléfono es opcional.
 * La regla «nombre o cuenta» la valida SalonService.abrirPedido.
 */
export class ClienteMesaDto {
  /** Mínimo 2 caracteres: lo valida SalonService.abrirPedido (CLIENTE_NOMBRE_REQUERIDO). */
  @IsOptional()
  @IsString({ message: 'El nombre del cliente debe ser un texto' })
  nombre?: string;

  /** Opcional. SalonService lo normaliza a dígitos y exige 9 dígitos que empiezan en 9 si viene. */
  @IsOptional()
  @IsString({ message: 'El teléfono debe ser un texto' })
  telefono?: string;
}

export class AbrirPedidoMesaDto {
  /** Al menos una mesa, salvo con enEsperaMesa (lista de espera: sin mesa). Lo valida SalonService. */
  @IsOptional()
  @IsArray({ message: 'mesas debe ser una lista de IDs de mesas' })
  mesas?: (number | string)[];

  /** Lista de espera: el pedido nace sin mesa (cliente esperando afuera). Exige nombre y celular. */
  @IsOptional()
  @IsBoolean({ message: 'enEsperaMesa debe ser verdadero o falso' })
  enEsperaMesa?: boolean;

  @IsArray({ message: 'Las líneas del pedido son requeridas' })
  @ValidateNested({ each: true })
  @Type(() => LineaPedidoDto)
  lineas!: LineaPedidoDto[];

  /** «Servicio o producto» libre (descripción y monto). Lo valida PedidosService (permiso pedidos/cargo_libre). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CargoLibreDto)
  cargosLibres?: CargoLibreDto[];

  @IsOptional()
  @IsString()
  nota?: string;

  @IsOptional()
  @IsString()
  cuponCodigo?: string;

  /** Cupón «Lo da el personal» que se da al cliente al abrir el pedido (ver CrearPedidoDto.cuponDarId). */
  @IsOptional()
  @IsString()
  cuponDarId?: string;

  /** Puntos que canjea el cliente elegido por celular (1 punto = S/ 1). Mismas reglas que la carta; lo valida PedidosService. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  puntosCanje?: number;

  @IsOptional()
  @IsString()
  canal?: 'MOZO' | 'CAJA';

  @IsOptional()
  @IsBoolean()
  esPersonal?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => PagoPersonalDto)
  pagoPersonal?: PagoPersonalDto;

  /** Personas de la mesa: si viene, la capacidad de las mesas se valida como en reservas (confirmarCapacidad la permite). */
  @IsOptional()
  @IsInt({ message: 'personas debe ser un número entero' })
  @Min(1, { message: 'personas debe ser al menos 1' })
  personas?: number;

  @IsOptional()
  @IsBoolean({ message: 'confirmarCapacidad debe ser verdadero o falso' })
  confirmarCapacidad?: boolean;

  @IsOptional()
  colaboradorPartyId?: number | string;

  /** Celular (9 dígitos o internacional con «+») de un cliente con cuenta: el pedido queda a su nombre y suma puntos al cobrar. Sin él: invitado. */
  @IsOptional()
  @Matches(/^(9\d{8}|\+[\d\s()-]+)$/, { message: 'El celular debe tener 9 dígitos y empezar con 9, o un número internacional con + y código de país' })
  clienteTelefono?: string;

  /** Id del party de un cliente con cuenta (buscador de clientes). Con clienteTelefono gana el celular. */
  @IsOptional()
  @Matches(/^\d+$/, { message: 'clientePartyId debe ser un id numérico' })
  clientePartyId?: string;

  // reserva que se sienta con este pedido (viene de POST /admin/reservas/:id/sentar)
  @IsOptional()
  reservaId?: number | string;

  @IsOptional()
  @ValidateNested()
  @Type(() => ClienteMesaDto)
  cliente?: ClienteMesaDto;

  /** Nombre corto opcional para reconocer la mesa en el plano. Solo se usa si no viene cliente.nombre y el pedido no es de cuenta. */
  @IsOptional()
  @IsString({ message: 'El nombre del cliente debe ser un texto' })
  @MaxLength(40, { message: 'El nombre del cliente no puede pasar de 40 caracteres' })
  clienteNombre?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => PagoPedidoDto)
  pago?: PagoPedidoDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ComprobantePedidoDto)
  comprobante?: ComprobantePedidoDto;

  /** Propina opcional en soles, aparte de la venta. Se ignora si el interruptor del canal (mozo o caja) está apagado. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  propina?: number;
}

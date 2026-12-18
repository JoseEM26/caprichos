import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  GoneException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { AccesoGuard } from '../acceso/acceso.guard';
import { Permiso } from '../acceso/permiso.decorator';
import { ClientesService } from './clientes.service';
import { FacturacionClienteService } from './facturacion-cliente.service';
import { DireccionesClienteService } from './direcciones-cliente.service';
import { ComprasRecurrentesService } from './compras-recurrentes.service';
import { PuntosService } from './puntos.service';
import { FiltrosClientesDto } from './clientes-filtros';
import {
  AjustarPuntosDto,
  EditarClienteAdminDto,
  RegistrarMostradorDto,
} from './clientes.tipos';

@Controller('admin/clientes')
@UseGuards(AccesoGuard)
export class ClientesAdminController {
  constructor(
    private readonly clientesService: ClientesService,
    private readonly puntosService: PuntosService,
    private readonly direcciones: DireccionesClienteService,
    private readonly facturacion: FacturacionClienteService,
    private readonly recurrentes: ComprasRecurrentesService,
  ) {}

  /** Cliente con cuenta por celular exacto (9 dígitos) para atender un pedido. */
  @Get('por-telefono/:telefono')
  @Permiso([
    { modulo: 'pedidos', accion: 'crear' },
    { modulo: 'clientes', accion: 'ver' },
  ])
  async buscarPorTelefono(@Param('telefono') telefono: string, @Req() req: any) {
    if (!/^9\d{8}$/.test(telefono ?? '')) {
      throw new BadRequestException({ codigo: 'TELEFONO_INVALIDO', mensaje: 'El celular debe tener 9 dígitos y empezar con 9.' });
    }
    const r = await this.direcciones.buscarPorTelefono(telefono, req.usuario?.partyId);
    if (!r.encontrado) return r;
    // RUC guardado en la cuenta para rellenar la factura (solo personal con permiso; nunca en la carta pública)
    // Compras recurrentes (hasta 3) para sugerirlas con un clic en Caja
    if (!r.conCuenta) return { ...r, facturacion: null, recurrentes: [] };
    return {
      ...r,
      facturacion: await this.facturacion.obtener(r.party),
      recurrentes: await this.recurrentes.deCliente(BigInt(r.party)),
    };
  }

  /** Panel «Preferencias» (solo al pulsarlo): más pedidos, últimos pedidos y última compra. También para invitados. */
  @Get('preferencias/:partyId')
  @Permiso([
    { modulo: 'pedidos', accion: 'crear' },
    { modulo: 'clientes', accion: 'ver' },
  ])
  async preferencias(@Param('partyId') partyId: string) {
    if (!/^\d{1,18}$/.test(partyId ?? '')) {
      throw new BadRequestException({ codigo: 'CLIENTE_INVALIDO', mensaje: 'Cliente no válido.' });
    }
    return this.recurrentes.preferenciasDe(BigInt(partyId));
  }

  /** Retirada: los clientes ya no se buscan por DNI. */
  @Get('por-dni/:dni')
  @Permiso([
    { modulo: 'pedidos', accion: 'crear' },
    { modulo: 'clientes', accion: 'ver' },
  ])
  buscarPorDniRetirado(): never {
    throw new GoneException({
      codigo: 'BUSQUEDA_DNI_RETIRADA',
      mensaje: 'Los clientes ya no se buscan por DNI. Busca por celular.',
    });
  }

  @Get()
  @Permiso('clientes', 'ver')
  async listar(@Query() filtros: FiltrosClientesDto, @Req() req?: any) {
    const ip = (req?.ip || req?.headers?.['x-forwarded-for']) as string | undefined;
    return this.clientesService.listarAdmin(filtros, req?.usuario, ip);
  }

  /** Excel con todos los clientes del filtro actual (hasta 10.000). Solo ADMIN: lleva el celular completo. */
  @Get('exportar')
  @Permiso('clientes', 'ver')
  async exportar(@Query() filtros: FiltrosClientesDto, @Req() req: any, @Res() res: Response) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    const r = await this.clientesService.exportarAdmin(filtros, req.usuario, ip);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${r.nombre}"`);
    res.setHeader('X-Filas', String(r.filas));
    res.send(Buffer.from(r.archivo));
  }

  /** Participantes de un sorteo en vivo con los mismos filtros: solo «María G.» y «···123» (se muestra en público). */
  @Get('participantes')
  @Permiso('clientes', 'ver')
  async participantes(@Query() filtros: FiltrosClientesDto) {
    return this.clientesService.participantesSorteo(filtros);
  }

  /** Al terminar un sorteo: deja constancia en la auditoría (filtro, cantidad y ganadores enmascarados). */
  @Post('sorteo-realizado')
  @Permiso('clientes', 'ver')
  async registrarSorteo(@Query() filtros: FiltrosClientesDto, @Body() cuerpo: any, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.clientesService.registrarSorteo(filtros, cuerpo ?? {}, req.usuario, ip);
  }

  @Get(':id')
  @Permiso('clientes', 'ver')
  async obtenerFicha(@Param('id') id: string, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.clientesService.obtenerFichaAdmin(id, req.usuario, ip);
  }

  /** Avatar completo del cliente (configuración 3D y retrato) para verlo desde la lista. */
  @Get(':id/avatar')
  @Permiso('clientes', 'ver')
  async avatarDelCliente(@Param('id') id: string) {
    if (!/^\d+$/.test(id)) throw new BadRequestException({ codigo: 'ID_INVALIDO', mensaje: 'Cliente no válido' });
    return this.clientesService.avatarDeCuenta(id);
  }

  /** Historial de compras del cliente, paginado. */
  @Get(':id/pedidos')
  @Permiso('clientes', 'ver')
  async pedidosDelCliente(@Param('id') id: string, @Query('pagina') pagina?: string, @Query('limite') limite?: string) {
    return this.clientesService.listarPedidosCliente(id, Number(pagina) || 1, Number(limite) || 10);
  }

  /** Qué pidió en una compra (líneas, descuentos, envío, propina, pago, comprobante). */
  @Get(':id/pedidos/:pedidoId')
  @Permiso('clientes', 'ver')
  async detallePedido(@Param('id') id: string, @Param('pedidoId') pedidoId: string) {
    return this.clientesService.detallePedidoCliente(id, pedidoId);
  }

  @Post()
  @Permiso('clientes', 'editar')
  async crearEnMostrador(@Body() dto: RegistrarMostradorDto, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.clientesService.crearEnMostrador(dto, req.usuario?.partyId, ip);
  }

  @Patch(':id')
  @Permiso('clientes', 'editar')
  async editar(
    @Param('id') id: string,
    @Body() dto: EditarClienteAdminDto,
    @Req() req: any,
  ) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.clientesService.editarCliente(id, dto, req.usuario?.partyId, ip);
  }

  /** Solo ADMIN: libera los límites de código y de contraseña del celular del cliente (queda auditado). */
  @Post(':id/liberar-intentos')
  @Permiso('clientes', 'editar')
  async liberarIntentos(@Param('id') id: string, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.clientesService.liberarIntentosCodigo(id, req.usuario, ip);
  }

  @Patch(':id/estado')
  @Permiso('clientes', 'editar')
  async cambiarEstado(
    @Param('id') id: string,
    @Body('activo') activo: boolean,
    @Req() req: any,
  ) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.clientesService.cambiarEstado(id, activo, req.usuario?.partyId, ip);
  }

  @Post(':id/ajustar-puntos')
  @Permiso('puntos', 'ajustar')
  async ajustarPuntos(
    @Param('id') id: string,
    @Body() dto: AjustarPuntosDto,
    @Req() req: any,
  ) {
    if (String(req.usuario?.rol ?? '').toUpperCase() !== 'ADMIN') {
      throw new ForbiddenException({ codigo: 'SOLO_ADMIN', mensaje: 'Solo el administrador puede ajustar puntos.' });
    }
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.puntosService.ajustarManual(
      id,
      dto,
      req.usuario?.partyId,
      ip,
    );
  }

  @Get(':id/puntos-historial')
  @Permiso('puntos', 'ver')
  async listarHistorialPuntos(@Param('id') id: string) {
    return this.puntosService.listarMovimientos(id);
  }
}

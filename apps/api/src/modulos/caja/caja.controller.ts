import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AccesoGuard } from '../acceso/acceso.guard';
import { Permiso } from '../acceso/permiso.decorator';
import { CajaService } from './caja.service';
import { CobrosService } from './cobros.service';
import { AbrirCajaDto } from './dto/abrir-caja.dto';
import { CobrarDto } from './dto/cobrar.dto';
import { AnularCobroDto } from './dto/anular-cobro.dto';
import { AnularCobroCerradaDto } from './dto/anular-cobro-cerrada.dto';
import { RechazarCobroMozoDto } from './dto/rechazar-cobro-mozo.dto';
import { CrearMovimientoDto } from './dto/movimiento.dto';
import { AnularMovimientoDto } from './dto/anular-movimiento.dto';
import { MarcarCoordinadoDto } from './dto/marcar-coordinado.dto';

@Controller('admin/caja')
@UseGuards(AccesoGuard)
export class CajaController {
  constructor(
    private readonly cajaService: CajaService,
    private readonly cobrosService: CobrosService,
  ) {}

  @Post('abrir')
  @Permiso('caja', 'abrir')
  async abrirCaja(@Body() dto: AbrirCajaDto, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.cajaService.abrirCaja(dto, req.usuario, ip);
  }

  @Get('actual')
  @Permiso('caja', 'ver')
  async obtenerCajaActual(@Req() req: any) {
    return this.cajaService.obtenerCajaActual(req.usuario);
  }

  @Post('cobrar')
  @Permiso([
    { modulo: 'caja', accion: 'cobrar' },
    { modulo: 'mesas', accion: 'abrir' },
  ])
  async cobrar(@Body() dto: CobrarDto, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    // El origen CULQI solo lo pone la pasarela; nunca lo manda el cuerpo de la petición
    return this.cobrosService.cobrar({ ...dto, origen: undefined }, req.usuario, ip);
  }

  @Post('pedidos/:id/rechazar-cobro-mozo')
  @Permiso('caja', 'cobrar')
  async rechazarCobroMozo(@Param('id') id: string, @Body() dto: RechazarCobroMozoDto, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.cobrosService.rechazarCobroMozo(id, dto, req.usuario, ip);
  }

  @Post('cobros/:id/anular')
  @Permiso('caja', 'cobrar')
  async anularCobro(@Param('id') id: string, @Body() dto: AnularCobroDto, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.cobrosService.anularCobro(id, dto, req.usuario, ip, false, false, true, true);
  }

  @Post('cobros/:id/anular-cerrada')
  @Permiso('caja', 'cobrar')
  async anularCobroCajaCerrada(@Param('id') id: string, @Body() dto: AnularCobroCerradaDto, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.cobrosService.anularCobroCajaCerrada(id, dto, req.usuario, ip, false, true);
  }

  @Post('movimientos')
  @Permiso('caja', 'movimientos')
  async crearMovimiento(@Body() dto: CrearMovimientoDto, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.cajaService.crearMovimiento(dto, req.usuario, ip);
  }

  @Get('movimientos')
  @Permiso('caja', 'movimientos')
  async listarMovimientos() {
    return this.cajaService.listarMovimientos();
  }

  @Post('movimientos/:id/anular')
  @Permiso('caja', 'movimientos')
  async anularMovimiento(
    @Param('id') id: string,
    @Body() dto: AnularMovimientoDto,
    @Req() req: any,
  ) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.cajaService.anularMovimiento(id, dto, req.usuario, ip);
  }

  @Get('por-cobrar')
  @Permiso('caja', 'ver')
  async listarPorCobrar(@Req() req: any) {
    return this.cobrosService.listarPorCobrar(req.usuario);
  }

  @Post('pedidos/:id/coordinado')
  @Permiso('caja', 'cobrar')
  async marcarCoordinado(
    @Param('id') id: string,
    @Body() dto: MarcarCoordinadoDto,
    @Req() req: any,
  ) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.cobrosService.marcarCoordinado(id, req.usuario, ip, dto);
  }
}

import { Body, Controller, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AccesoGuard } from '../acceso/acceso.guard';
import { Permiso } from '../acceso/permiso.decorator';
import { BonoActivoDto, BonoDiaQueryDto, BonoDiasQueryDto, BonoEscalaDto, BonoForzarDto } from './dto/bono-rendimiento.dto';
import { BonoRendimientoService } from './bono-rendimiento.service';

const ipDe = (req: any): string | undefined => {
  const raw = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
  return raw ? (raw.split(',')[0] || '').trim() : undefined;
};

/** Bono por rendimiento diario: planilla/ver para consultar y planilla/administrar para editar las escalas. */
@Controller('admin/bono-rendimiento')
@UseGuards(AccesoGuard)
export class BonoRendimientoController {
  constructor(private readonly bono: BonoRendimientoService) {}

  @Get('activo')
  @Permiso('planilla', 'ver')
  activo() {
    return this.bono.interruptor();
  }

  @Put('activo')
  @Permiso('planilla', 'administrar')
  cambiarActivo(@Body() dto: BonoActivoDto, @Req() req: any) {
    return this.bono.cambiarActivo(dto.activo, req.usuario, ipDe(req));
  }

  @Get('escalas')
  @Permiso('planilla', 'ver')
  escalas() {
    return this.bono.listar();
  }

  @Get('dia')
  @Permiso('planilla', 'ver')
  dia(@Query() q: BonoDiaQueryDto) {
    return this.bono.estado(q.fecha);
  }

  @Get('dias')
  @Permiso('planilla', 'ver')
  dias(@Query() q: BonoDiasQueryDto) {
    return this.bono.dias(q.desde, q.hasta);
  }

  @Post('dias/forzar')
  @Permiso('planilla', 'administrar')
  forzar(@Body() dto: BonoForzarDto, @Req() req: any) {
    return this.bono.forzarDia(dto.fecha, dto.motivo, req.usuario, ipDe(req));
  }

  @Post('escalas')
  @Permiso('planilla', 'administrar')
  crear(@Body() dto: BonoEscalaDto, @Req() req: any) {
    return this.bono.crear(dto, req.usuario, ipDe(req));
  }

  @Put('escalas/:id')
  @Permiso('planilla', 'administrar')
  editar(@Param('id') id: string, @Body() dto: BonoEscalaDto, @Req() req: any) {
    return this.bono.editar(Number(id), dto, req.usuario, ipDe(req));
  }
}

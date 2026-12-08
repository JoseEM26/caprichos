import { Body, Controller, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AccesoGuard } from '../acceso/acceso.guard';
import { Permiso } from '../acceso/permiso.decorator';
import { AfpPersonaDto, TasaAfpDto, AjusteDto, AnularAjusteDto, ExtraDto, PagarPlanillaDto, MiPlanillaDto, PlanillaFechaDto, PrestamoDto, ReabrirPlanillaDto, RecurrenteDto, RecurrenteEditarDto, SeleccionDto, SueldoDto, TarifaEspecialDto } from './dto/planilla.dto';
import { jornadaDe } from './asistencia.calculo';
import { PlanillaService } from './planilla.service';
import { PrestamosService } from './prestamos.service';

const ipDe = (req: any): string | undefined => {
  const raw = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
  return raw ? (raw.split(',')[0] || '').trim() : undefined;
};

/** Planilla del personal: solo ADMIN (planilla/ver y planilla/administrar). Nunca mueve caja. */
@Controller('admin/planilla')
@UseGuards(AccesoGuard)
export class PlanillaController {
  constructor(
    private readonly planilla: PlanillaService,
    private readonly prestamos: PrestamosService,
  ) {}

  @Get()
  @Permiso('planilla', 'ver')
  listar(@Query() q: PlanillaFechaDto) {
    return this.planilla.listar(q.fecha, new Date(), q.modo, { desde: q.desde, hasta: q.hasta });
  }

  @Get('persona/:partyId')
  @Permiso('planilla', 'ver')
  detalle(@Param('partyId') partyId: string, @Query() q: PlanillaFechaDto) {
    return this.planilla.detalle(Number(partyId), q.fecha ?? jornadaDe(new Date()).jornada, q.excluir ? q.excluir.split(',').filter(Boolean) : [], new Date(), {
      cuotas: q.omitirCuotas ? q.omitirCuotas.split(',').filter(Boolean) : [],
      recurrentes: q.omitirRecurrentes ? q.omitirRecurrentes.split(',').filter(Boolean) : [],
      incluirAnteriores: q.incluirAnteriores ? q.incluirAnteriores.split(',').filter(Boolean) : [],
    });
  }

  @Get('persona/:partyId/historial')
  @Permiso('planilla', 'ver')
  historial(@Param('partyId') partyId: string) {
    return this.planilla.historial(Number(partyId));
  }

  @Get('sueldo/:partyId')
  @Permiso('planilla', 'ver')
  verSueldo(@Param('partyId') partyId: string) {
    return this.planilla.obtenerSueldo(Number(partyId));
  }

  @Put('sueldo/:partyId')
  @Permiso('planilla', 'administrar')
  sueldo(@Param('partyId') partyId: string, @Body() dto: SueldoDto, @Req() req: any) {
    return this.planilla.guardarSueldo(Number(partyId), dto, req.usuario, ipDe(req));
  }

  @Get('afp/tasas')
  @Permiso('planilla', 'ver')
  tasasAfp() {
    return this.planilla.listarTasasAfp();
  }

  @Put('afp/tasas/:codigo')
  @Permiso('planilla', 'administrar')
  guardarTasaAfp(@Param('codigo') codigo: string, @Body() dto: TasaAfpDto, @Req() req: any) {
    return this.planilla.guardarTasaAfp(codigo, dto, req.usuario, ipDe(req));
  }

  @Get('afp/:partyId')
  @Permiso('planilla', 'ver')
  verAfp(@Param('partyId') partyId: string) {
    return this.planilla.obtenerAfp(Number(partyId));
  }

  @Put('afp/:partyId')
  @Permiso('planilla', 'administrar')
  afp(@Param('partyId') partyId: string, @Body() dto: AfpPersonaDto, @Req() req: any) {
    return this.planilla.guardarAfp(Number(partyId), dto, req.usuario, ipDe(req));
  }

  @Post('adelantos')
  @Permiso('planilla', 'administrar')
  adelanto(@Body() dto: AjusteDto, @Req() req: any) {
    return this.planilla.crearAjuste('ADELANTO', dto, req.usuario, ipDe(req));
  }

  @Post('descuentos')
  @Permiso('planilla', 'administrar')
  descuento(@Body() dto: AjusteDto, @Req() req: any) {
    return this.planilla.crearAjuste('DESCUENTO', dto, req.usuario, ipDe(req));
  }

  @Post('bonos')
  @Permiso('planilla', 'administrar')
  bono(@Body() dto: AjusteDto, @Req() req: any) {
    return this.planilla.crearAjuste('BONO', dto, req.usuario, ipDe(req));
  }

  @Post('ajustes/:id/anular')
  @Permiso('planilla', 'administrar')
  anular(@Param('id') id: string, @Body() dto: AnularAjusteDto, @Req() req: any) {
    return this.planilla.anularAjuste(Number(id), dto.motivo, req.usuario, ipDe(req));
  }

  @Post('extras')
  @Permiso('planilla', 'administrar')
  extra(@Body() dto: ExtraDto, @Req() req: any) {
    return this.planilla.aprobarExtra(dto.partyId, dto.jornada, dto.aprobada, req.usuario, ipDe(req));
  }

  /** Guarda o quita una selección del pago (consumo, cuota o descuento personalizado) de un período abierto. */
  @Post('seleccion')
  @Permiso('planilla', 'administrar')
  seleccion(@Body() dto: SeleccionDto, @Req() req: any) {
    return this.planilla.seleccionar(dto.partyId, dto.fecha, dto.tipo, dto.refId, dto.activo, req.usuario, ipDe(req));
  }

  @Post('pagar')
  @Permiso('planilla', 'administrar')
  pagar(@Body() dto: PagarPlanillaDto, @Req() req: any) {
    return this.planilla.pagar(dto.partyId, dto.fecha, dto.excluirConsumoIds ?? [], req.usuario, ipDe(req), new Date(), {
      cuotas: dto.omitirCuotaIds ?? [],
      recurrentes: dto.omitirRecurrenteIds ?? [],
      incluirAnteriores: dto.incluirConsumoIds ?? [],
    }, { pagarIgualMotivo: dto.pagarIgualMotivo, sinDescontarAnteriores: dto.sinDescontarAnteriores, periodoEnCursoMotivo: dto.pagarPeriodoEnCursoMotivo });
  }

  @Post('periodos/:id/reabrir')
  @Permiso('planilla', 'administrar')
  reabrir(@Param('id') id: string, @Body() dto: ReabrirPlanillaDto, @Req() req: any) {
    return this.planilla.reabrir(Number(id), dto.motivo, req.usuario, ipDe(req));
  }

  // Tarifas especiales por persona (p. ej. domingos desde las 19:00 a S/ 15 la hora)

  @Get('persona/:partyId/tarifas-especiales')
  @Permiso('planilla', 'ver')
  verTarifasEspeciales(@Param('partyId') partyId: string) {
    return this.planilla.listarTarifasEspeciales(Number(partyId));
  }

  @Post('tarifas-especiales')
  @Permiso('planilla', 'administrar')
  crearTarifaEspecial(@Body() dto: TarifaEspecialDto, @Req() req: any) {
    return this.planilla.crearTarifaEspecial(dto, req.usuario, ipDe(req));
  }

  @Put('tarifas-especiales/:id')
  @Permiso('planilla', 'administrar')
  editarTarifaEspecial(@Param('id') id: string, @Body() dto: TarifaEspecialDto, @Req() req: any) {
    return this.planilla.editarTarifaEspecial(Number(id), dto, req.usuario, ipDe(req));
  }

  // Préstamos con cuotas y descuentos recurrentes (Netflix)

  @Get('persona/:partyId/prestamos')
  @Permiso('planilla', 'ver')
  verPrestamos(@Param('partyId') partyId: string) {
    return this.prestamos.listar(Number(partyId));
  }

  @Post('prestamos')
  @Permiso('planilla', 'administrar')
  crearPrestamo(@Body() dto: PrestamoDto, @Req() req: any) {
    return this.prestamos.crear(dto, req.usuario, ipDe(req));
  }

  @Post('prestamos/:id/anular')
  @Permiso('planilla', 'administrar')
  anularPrestamo(@Param('id') id: string, @Body() dto: AnularAjusteDto, @Req() req: any) {
    return this.prestamos.anular(Number(id), dto.motivo, req.usuario, ipDe(req));
  }

  @Post('recurrentes')
  @Permiso('planilla', 'administrar')
  crearRecurrente(@Body() dto: RecurrenteDto, @Req() req: any) {
    return this.prestamos.crearRecurrente(dto, req.usuario, ipDe(req));
  }

  @Put('recurrentes/:id')
  @Permiso('planilla', 'administrar')
  editarRecurrente(@Param('id') id: string, @Body() dto: RecurrenteEditarDto, @Req() req: any) {
    return this.prestamos.editarRecurrente(Number(id), dto, req.usuario, ipDe(req));
  }
}

/** Mi información de pago: cualquier persona autenticada con asistencia, SIEMPRE sobre su propia cuenta (nunca recibe partyId). */
@Controller('admin/mi-planilla')
@UseGuards(AccesoGuard)
export class MiPlanillaController {
  constructor(private readonly planilla: PlanillaService) {}

  @Get()
  @Permiso('asistencia', 'marcar')
  mia(@Req() req: any, @Query() q: MiPlanillaDto) {
    return this.planilla.miPlanilla(req.usuario.partyId, q.periodo);
  }
}

import { Body, Controller, ForbiddenException, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AccesoGuard } from '../acceso/acceso.guard';
import { Permiso } from '../acceso/permiso.decorator';
import { EscritorioOperativoService } from './escritorio-operativo.service';
import { CumpleanosSaludoService } from './cumpleanos-saludo.service';

const esAdmin = (req: any): boolean => (req?.usuario?.roles ?? [req?.usuario?.rol]).includes('ADMIN');

@Controller('admin/escritorio')
@UseGuards(AccesoGuard)
export class EscritorioOperativoController {
  constructor(
    private readonly escritorio: EscritorioOperativoService,
    private readonly saludo: CumpleanosSaludoService,
  ) {}

  /** Escritorio del personal (todo rol salvo ADMIN): conteos y horarios, sin dinero, solo los bloques que su permiso alcanza. */
  @Get('mio')
  mio(@Req() req: any) {
    return this.escritorio.mio(req.usuario);
  }

  /** Cumpleaños más cercanos del personal activo: solo ADMIN y SUPERVISOR. */
  @Get('cumpleanos')
  @Permiso('escritorio', 'cumpleanos')
  cumpleanos(@Query('dias') dias?: string) {
    return this.escritorio.cumpleanos(dias ? Number(dias) : undefined);
  }

  /** Quién cumple años HOY (solo nombre abreviado, sin fecha ni edad): cualquier persona del panel; el ADMIN puede apagarlo. */
  @Get('cumpleanos-hoy')
  cumpleanosHoy(@Req() req: any) {
    return this.escritorio.cumpleanosHoy(req.usuario.partyId);
  }

  /** Cumpleaños de clientes (sin edad, celular enmascarado): solo con permiso de ver clientes. */
  @Get('cumpleanos-clientes')
  @Permiso('clientes', 'ver')
  cumpleanosClientes(@Req() req: any, @Query('dias') dias?: string) {
    return this.escritorio.cumpleanosClientes(req.usuario, dias ? Number(dias) : undefined);
  }

  /** Textos del saludo de cumpleaños (saludo y saludo con cortesía). Solo ADMIN. */
  @Get('cumpleanos-clientes/mensaje')
  leerMensajeCumpleanos(@Req() req: any) {
    if (!esAdmin(req)) throw new ForbiddenException({ codigo: 'SOLO_ADMIN', mensaje: 'Solo un administrador puede ver o cambiar este mensaje' });
    return this.saludo.leerTextos();
  }

  /** Guarda los textos del saludo de cumpleaños. Solo ADMIN. */
  @Put('cumpleanos-clientes/mensaje')
  guardarMensajeCumpleanos(@Req() req: any, @Body() body: { saludo?: string; saludoCortesia?: string; anticipado?: string; anticipadoCortesia?: string }) {
    if (!esAdmin(req)) throw new ForbiddenException({ codigo: 'SOLO_ADMIN', mensaje: 'Solo un administrador puede ver o cambiar este mensaje' });
    return this.saludo.guardarTextos(body);
  }

  /** Saluda a un cliente que cumple hoy: por WhatsApp si hay ventana abierta, si no con un enlace wa.me. */
  @Post('cumpleanos-clientes/:partyId/saludo')
  @Permiso('cortesias', 'dar')
  saludar(@Param('partyId') partyId: string, @Body() body: { conCortesia?: boolean }, @Req() req: any) {
    const ip = (req.ip || req.headers?.['x-forwarded-for']) as string | undefined;
    return this.saludo.saludar(partyId, body?.conCortesia === true, req.usuario, ip);
  }
}

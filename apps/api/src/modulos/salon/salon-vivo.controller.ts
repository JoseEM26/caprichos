import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional } from 'class-validator';
import { AccesoGuard } from '../acceso/acceso.guard';
import { Permiso } from '../acceso/permiso.decorator';
import { SalonVivoCamaraService, VISTAS_REMOTAS, VistaRemota } from './salon-vivo-camara.service';
import { SalonVivoService } from './salon-vivo.service';

export class CamaraRemotaDto {
  @IsOptional()
  @IsIn(VISTAS_REMOTAS)
  vista?: VistaRemota | null;
}

@Controller('admin/salon/en-vivo')
@UseGuards(AccesoGuard)
export class SalonVivoController {
  constructor(private readonly vivo: SalonVivoService, private readonly camara: SalonVivoCamaraService) {}

  /** GET /admin/salon/en-vivo (salon_vivo/ver): plano y estado real del salón, solo lectura y sin datos personales. */
  @Get()
  @Permiso('salon_vivo', 'ver')
  obtener() {
    return this.vivo.obtener();
  }

  /** PUT /admin/salon/en-vivo/camara (salon_vivo/ver, el mismo de la pantalla): fija la vista de la TV; null la suelta. */
  @Put('camara')
  @Permiso('salon_vivo', 'ver')
  async fijarCamara(@Body() dto: CamaraRemotaDto) {
    return { camaraRemota: await this.camara.fijar(dto.vista ?? null) };
  }
}

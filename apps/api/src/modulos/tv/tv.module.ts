import { Module } from '@nestjs/common';
import { CocinaModule } from '../cocina/cocina.module';
import { PantallaLocalModule } from '../pantalla-local/pantalla-local.module';
import { SalonModule } from '../salon/salon.module';
import { TvController } from './tv.controller';
import { TvEventosService } from './tv-eventos.service';
import { TvGuard } from './tv.guard';
import { TvService } from './tv.service';

@Module({
  imports: [CocinaModule, SalonModule, PantallaLocalModule],
  controllers: [TvController],
  providers: [TvService, TvGuard, TvEventosService],
})
export class TvModule {}

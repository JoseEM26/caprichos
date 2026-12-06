import { Module } from '@nestjs/common';
import { EscritorioOperativoController } from './escritorio-operativo.controller';
import { EscritorioOperativoService } from './escritorio-operativo.service';
import { CumpleanosSaludoService } from './cumpleanos-saludo.service';
import { MensajesModule } from '../mensajes/mensajes.module';
import { CortesiasModule } from '../cortesias/cortesias.module';

@Module({
  imports: [MensajesModule, CortesiasModule],
  controllers: [EscritorioOperativoController],
  providers: [EscritorioOperativoService, CumpleanosSaludoService],
})
export class EscritorioModule {}

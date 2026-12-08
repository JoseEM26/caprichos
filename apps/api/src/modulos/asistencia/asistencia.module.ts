import { Module } from '@nestjs/common';
import { FeriadosController } from './feriados.controller';
import { FeriadosService } from './feriados.service';
import { ArchivosModule } from '../archivos/archivos.module';
import { VacacionesService } from './vacaciones.service';
import { VinculoController } from './vinculo.controller';
import { AsistenciaAdminController } from './asistencia-admin.controller';
import { AsistenciaCalendarioService } from './asistencia-calendario.service';
import { AsistenciaController, MiAsistenciaController } from './asistencia.controller';
import { AsistenciaPantallaPublicaController } from './asistencia-pantalla.controller';
import { MiPlanillaController, PlanillaController } from './planilla.controller';
import { BonoRendimientoController } from './bono-rendimiento.controller';
import { BonoRendimientoService } from './bono-rendimiento.service';
import { PlanillaBonoService } from './planilla-bono.service';
import { PlanillaService } from './planilla.service';
import { PlanillaPropinasService } from './planilla-propinas.service';
import { PropinasModule } from '../propinas/propinas.module';
import { PrestamosService } from './prestamos.service';
import { AsistenciaService } from './asistencia.service';
import { AsistenciaCorreccionesService } from './asistencia-correcciones.service';
import { AsistenciaSelfiesTarea } from './asistencia-selfies.tarea';
import { AsistenciaTurnosService } from './asistencia-turnos.service';
import { AsistenciaTurnosTarea } from './asistencia-turnos.tarea';
import { MiEquipoController, MisTurnosController, TurnosAprobacionController } from './asistencia-turnos.controller';
import { ChatbotModule } from '../chatbot/chatbot.module';
import { CorreoModule } from '../correo/correo.module';

@Module({
  imports: [PropinasModule, ArchivosModule, ChatbotModule, CorreoModule],
  controllers: [AsistenciaController, MiAsistenciaController, AsistenciaAdminController, AsistenciaPantallaPublicaController, PlanillaController, MiPlanillaController, FeriadosController, BonoRendimientoController, VinculoController, MisTurnosController, TurnosAprobacionController, MiEquipoController],
  providers: [AsistenciaService, AsistenciaCalendarioService, AsistenciaCorreccionesService, PlanillaService, PlanillaPropinasService, PlanillaBonoService, PrestamosService, FeriadosService, BonoRendimientoService, VacacionesService, AsistenciaSelfiesTarea, AsistenciaTurnosService, AsistenciaTurnosTarea],
  exports: [BonoRendimientoService, AsistenciaService, AsistenciaCorreccionesService, PlanillaService, PlanillaPropinasService, VacacionesService],
})
export class AsistenciaModule {}

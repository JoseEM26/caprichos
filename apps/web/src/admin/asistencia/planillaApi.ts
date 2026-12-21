import { api } from '../../comun/api';

export type Modalidad = 'SEMANAL' | 'MENSUAL';

export type MetodoValorHora = 'DIAS_HORAS' | 'TARIFA_HORA' | 'PROGRAMADAS';
export const ETIQUETA_METODO: Record<MetodoValorHora, string> = {
  DIAS_HORAS: 'Sueldo ÷ días del mes ÷ horas por día',
  TARIFA_HORA: 'Tarifa fija por hora (sin sueldo mensual)',
  PROGRAMADAS: 'Sueldo del período ÷ horas programadas (método anterior)',
};

export interface SueldoPersona {
  modalidad: Modalidad;
  semanal: number;
  mensual: number;
  metodo?: MetodoValorHora;
  diasMes?: number | null;
  horasDia?: number | null;
  tarifaHora?: number | null;
  /** Horas extra a partir de X horas por período (null = regla de turno). */
  horasExtraDesde?: number | null;
  /** Días de la semana (0 = domingo) que se pagan aunque no se trabajen; solo con horasExtraDesde. */
  descansosPagados?: number[];
  /** Descanso fijo por período (N días × H horas, como el Excel); reemplaza a los días de la semana. */
  descansoFijoDias?: number | null;
  descansoFijoHoras?: number | null;
}

/** Dato personal de pago (solo ADMIN). */
export interface PagoPersona { celular: string | null; medio: string | null }
export const MEDIOS_PAGO = ['YAPE', 'PLIN', 'TRANSFERENCIA', 'EFECTIVO'] as const;

/** Etiquetas de los descuentos (el valor del código no lleva tilde). */
export const CATEGORIAS_DESCUENTO = ['CONSUMO', 'MERMA', 'DANO', 'PRESTAMO', 'NETFLIX', 'OTRO'] as const;
export const ETIQUETA_CATEGORIA: Record<string, string> = { CONSUMO: 'Consumo', MERMA: 'Merma', DANO: 'Daño', PRESTAMO: 'Préstamo', NETFLIX: 'Netflix', OTRO: 'Otro', TARDANZA: 'Tardanza', AFP: 'AFP / ONP' };

/** Columnas del Excel del dueño, ya calculadas por el servidor. */
export interface ResumenExcel {
  pagoPorDia: number | null;
  valorHora: number;
  horasLaboradas: number;
  minutosLaborados: number;
  /** Trabajadas + extra marcadas (aprobada o no). Ausente en pagos antiguos. */
  horasMarcadas?: number;
  horasExtra: number;
  total: number;
  adicional: number;
  descuentos: number;
  descuentosPorCategoria: Record<string, number>;
  netoAPagar: number;
  adelanto: number;
  diferencia: number;
  /** Penalidad por tardanza del período (0 o ausente = sin penalidad). */
  penalidadTardanza?: number;
}

/** Penalidad por tardanza: la hora tarde no se paga y además se cobra su valor × el factor de Configuración. */
export interface PenalidadTardanza {
  total?: number;
  totalCents?: number;
  detalle: Array<{ fecha: string; minutos: number; monto: number }>;
}
/** Total en soles de la penalidad, aunque el servidor lo mande en céntimos. Sin dato = 0. */
export const totalPenalidad = (p?: PenalidadTardanza | null): number => (p ? p.total ?? (p.totalCents !== undefined ? p.totalCents / 100 : 0) : 0);

export interface FilaPlanilla {
  partyId: number;
  nombre: string;
  /** Rol de la cuenta (para filtrar la lista). */
  rol?: string | null;
  sueldo: SueldoPersona | null;
  pago?: PagoPersona;
  excel?: ResumenExcel;
  vinculo?: { tipo: 'PLANILLA' | 'CONTRATO_TEMPORAL'; fechaIngreso: string; fechaFin: string | null } | null;
  periodo?:{ desde: string; hasta: string };
  estado?: 'ABIERTO' | 'PAGADO';
  programadasH?: number;
  trabajadasH?: number;
  ganado?: number;
  consumos?: number;
  descuentos?: number;
  adelantos?: number;
  neto?: number;
  pendientes?: number;
  penalidad?: number;
  /** Lista por semana/mes: cuando el período elegido no es el de su modalidad. */
  aviso?: string;
  fueraDeModalidad?: boolean;
  /** Semanas del mes de una persona semanal (vista Mes). */
  semanas?: Array<{ desde: string; hasta: string; estado: 'ABIERTO' | 'PAGADO'; neto: number; pendientes: number }>;
  /** Fecha para abrir el panel (la primera semana sin pagar). */
  abrirFecha?: string;
  netoPagado?: number;
  netoPendiente?: number;
  /** Consumos de períodos anteriores sin cobrar (no entran en este pago salvo que se marquen). */
  consumosAnterioresPendiente?: number;
  /** Horas marcadas (trabajadas + extra) del período y extra que nadie aprobó (se paga S/ 0 hasta aprobarla). */
  horasMarcadasH?: number;
  extraSinAprobarH?: number;
  /** Persona activa sin sueldo configurado: no entra en la planilla. */
  sinSueldo?: boolean;
}

export interface CuotaPeriodoApi { id: string; prestamoId: string; numero: number; numCuotas: number; monto: number; motivo: string | null; cobrar: boolean; capital?: number; interes?: number; capitalCuota?: number; interesCuota?: number; interesPctMensual?: number }
export type PeriodicidadDescuento = 'SEMANAL' | 'MENSUAL' | 'UNICA';
export const ETIQUETA_PERIODICIDAD: Record<PeriodicidadDescuento, string> = { SEMANAL: 'cada semana', MENSUAL: 'cada mes', UNICA: 'una sola vez' };
/** Descuento o bono personalizado que toca en este período (monto = lo que resulta, ya convertido). */
export interface RecurrentePeriodoApi {
  id: string; tipo: string; nombre: string; monto: number; cobrar: boolean; periodicidad?: PeriodicidadDescuento;
  signo?: 'DESCUENTO' | 'BONO'; valorTipo?: 'MONTO' | 'PORCENTAJE'; valor?: number; desde?: string; hasta?: string | null;
}

export interface DiaPlanillaApi {
  jornada: string;
  estado: string;
  programadaMin: number;
  trabajadaMin: number;
  tardanzaMin: number;
  salidaAnticipadaMin: number;
  extraMin: number;
  extraAprobada: boolean;
  /** Modo planilla: la extra automática del día la quitó el administrador (no se paga). */
  extraQuitada?: boolean;
  extraAprobadaEn: string | null;
  /** Nombre del feriado activo de esa jornada (sus horas se pagan con recargo). */
  feriado?: string | null;
  recargo?: number;
  ganado?: number;
  /** Detalle del calendario (misma interpretación que calculó el pago). */
  horario?: { entrada: string; salida: string; almuerzo: string | null } | null;
  marcas?: Array<{ id: number | null; hora: string; rol: string | null; duplicada: boolean; estado: string }>;
  breakMin?: number;
  alertas?: string[];
  extraPendiente?: boolean;
  /** Descanso (sin horario) con entrada y salida: sus horas van como extra y solo se pagan si el admin las aprueba. */
  descansoTrabajado?: boolean;
  vacacion?: boolean;
  /** Tarifa especial que rige ese día (null/ausente = ninguna). */
  tarifaEspecial?: TarifaEspecialDia | null;
}

export interface ConsumoPlanillaApi {
  id: string;
  fecha: string;
  pedido: string;
  monto: number;
  cobrar: boolean;
  /** Productos del consumo («2 × Café (Grande)»). */
  productos?: string[];
  /** Es de un período anterior: queda sin cobrar salvo que se marque. */
  anterior?: boolean;
}

export interface AjustePlanillaApi {
  id: number;
  tipo: 'ADELANTO' | 'DESCUENTO' | 'BONO';
  categoria?: string;
  fecha: string;
  monto: number;
  motivo: string;
  anulado: boolean;
  anuladoMotivo: string | null;
}

export interface DetallePlanilla {
  partyId: number;
  nombre: string;
  periodo: { desde: string; hasta: string };
  sueldo: SueldoPersona;
  pago?: PagoPersona;
  excel?: ResumenExcel;
  tercerizado?: boolean;
  metodoValorHora?: MetodoValorHora;
  cuotas?: CuotaPeriodoApi[];
  recurrentes?: RecurrentePeriodoApi[];
  estado: 'ABIERTO' | 'PAGADO';
  periodoId: number | null;
  pagadoEn?: string;
  toleranciaMin: number;
  /** Ya no se usa (antes: % pagado por tardanza). Se ignora. */
  pctTardanza?: number;
  penalidadTardanza?: PenalidadTardanza;
  pendientes: number;
  /** Jornadas que bloquean «Marcar pagado». */
  jornadasPorRevisar?: string[];
  /** Horas extra sin aprobar (se pagan S/ 0 hasta aprobarlas; cuentan como pendientes). */
  extraSinAprobarH?: number;
  /** Otro período pagado que pisa estos días (cambio de modalidad): no se puede pagar. */
  periodoSolapado?: { desde: string; hasta: string } | null;
  resultado: {
    programadaMin: number;
    trabajadaMin: number;
    tardanzaMin: number;
    salidaAnticipadaMin: number;
    extraMin: number;
    extraAprobadaMin: number;
    umbralExtraHoras?: number | null;
    horasPeriodoMin?: number;
    extraSobreUmbralMin?: number;
    recargoExtra?: number;
    descansosPagadosDias?: string[];
    descansosPagadosMin?: number;
    descansosFijos?: { dias: number; horas: number } | null;
    pagoDescansos?: number;
    valorHora: number;
    pagoTrabajado: number;
    pagoTardanza?: number;
    penalidadTardanza?: number;
    /** Detalle por día de la penalidad (lo manda el servidor junto con el total). */
    penalidadTardanzaDetalle?: Array<{ fecha: string; minutos: number; monto: number }>;
    pagoExtra: number;
    /** Vacaciones pagadas en dinero dentro del período. */
    pagoVacaciones?: number;
    ganado: number;
    consumosCobrados: number;
    consumosPendientes: number;
    descuentos: number;
    adelantos: number;
    adicional?: number;
    descuentosPorCategoria?: Record<string, number>;
    netoAPagar?: number;
    neto: number;
  };
  dias: DiaPlanillaApi[];
  consumos: ConsumoPlanillaApi[];
  consumosAnterioresPendiente?: number;
  ajustes: AjustePlanillaApi[];
  /** Cada parte del neto con su razón (lo manda el servidor desde la versión con desglose; en períodos pagados antes puede faltar). */
  desglose?: LineaDesglose[];
  /** Detalle día por día del neto (suma = resultado.neto). Falta en períodos pagados antes de esta versión. */
  movimientos?: MovimientoPlanilla[];
  /** Descuentos y bonos personalizados que no caen en este período: empiezan después o ya terminaron. */
  recurrentesFueraDePeriodo?: RecurrenteFueraApi[];
  /** Propinas por día que se suman al neto (faltan en pagos hechos antes de esta versión). */
  propinas?: PropinasPlanilla;
}

/** Propina de un día en la planilla: su parte según las horas de ese día. `pendiente` = día de un período anterior. */
export interface LineaPropinaApi { fecha: string; totalLocal: number; horas: number; horasTotales: number; porcentaje: number; monto: number; pendiente: boolean }
export interface PropinasPlanilla { total: number; lineas: LineaPropinaApi[] }
export interface MovimientoPlanilla { fecha: string | null; concepto: string; monto: number; detalle?: string; tipo: 'INGRESO' | 'RESTA' | 'INFO' }
export type GrupoDesglose = 'TARDANZA' | 'CONSUMO' | 'ADELANTO' | 'DESCUENTO' | 'PRESTAMO' | 'RECURRENTE' | 'BONO';
export interface LineaDesglose { grupo: GrupoDesglose; concepto: string; monto: number; detalle?: string }
export interface RecurrenteFueraApi {
  id: string; nombre: string; signo: 'DESCUENTO' | 'BONO'; periodicidad: PeriodicidadDescuento; valorTipo: 'MONTO' | 'PORCENTAJE'; valor: number;
  estado: 'EMPIEZA' | 'TERMINO'; desde: string; hasta: string | null; proximoPeriodo: { desde: string; hasta: string } | null;
}
/** Selección del pago que se guarda por persona y período (consumo, cuota o descuento personalizado). */
export type TipoSeleccion = 'CONSUMO_EXCLUIDO' | 'CONSUMO_ANTERIOR_INCLUIDO' | 'CUOTA_OMITIDA' | 'RECURRENTE_OMITIDO';
/** Clave de una selección en curso (un consumo y una cuota pueden tener el mismo id). */
export const claveSeleccion = (tipo: TipoSeleccion, refId: string) => `${tipo}:${refId}`;

/** Misma fórmula del servidor: semanal = mensual×12/52; mensual = semanal×52/12 (a céntimos). */
export function sueldoEquivalente(modalidad: Modalidad, monto: number): { semanal: number; mensual: number } {
  const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  return modalidad === 'MENSUAL' ? { semanal: r2((monto * 12) / 52), mensual: r2(monto) } : { semanal: r2(monto), mensual: r2((monto * 52) / 12) };
}

export const soles = (n: number | undefined | null) => (n === undefined || n === null ? '—' : `S/ ${n.toFixed(2)}`);

export interface ListaPlanilla {
  fecha: string;
  modo?: 'SEMANA' | 'MES' | null;
  vista?: { desde: string; hasta: string } | null;
  totales?: { personas: number; aPagar: number; pagado: number; pendiente: number; pagados: number };
  filas: FilaPlanilla[];
}
/** `modo` RANGO usa `rango` (desde/hasta libres, máx. 93 días): estimado, no se paga ahí. */
export const listarPlanilla = (fecha?: string, modo?: 'SEMANA' | 'MES' | 'RANGO', rango?: { desde: string; hasta: string }) => {
  const q = [fecha ? `fecha=${fecha}` : '', modo ? `modo=${modo}` : '', modo === 'RANGO' && rango ? `desde=${rango.desde}&hasta=${rango.hasta}` : ''].filter(Boolean).join('&');
  return api.get<ListaPlanilla>(`/admin/planilla${q ? `?${q}` : ''}`);
};
/** Las selecciones del pago (consumos, cuotas, descuentos personalizados) las guarda el servidor por persona y período. */
export const detallePlanilla = (partyId: number, fecha: string) => api.get<DetallePlanilla>(`/admin/planilla/persona/${partyId}?fecha=${fecha}`);
export interface SueldoHistorial extends SueldoPersona { /** null = desde siempre */ vigenteDesde: string | null; creadoEn: string }
export const obtenerSueldo = (partyId: number) => api.get<{ sueldo: SueldoPersona | null; pago?: PagoPersona | null; celularUsuario?: string; historial?: SueldoHistorial[] }>(`/admin/planilla/sueldo/${partyId}`);
export interface DatosSueldoExtra {
  /** Desde qué día rige el sueldo (AAAA-MM-DD); vacío = hoy. */
  vigenteDesde?: string;
  metodo?: MetodoValorHora;
  diasMes?: number | null;
  horasDia?: number | null;
  tarifaHora?: number | null;
  horasExtraDesde?: number | null;
  descansosPagados?: number[];
  descansoFijoDias?: number | null;
  descansoFijoHoras?: number | null;
  pagoCelular?: string | null;
  pagoMedio?: string | null;
  /** Confirma que el cambio rige solo desde el período de hoy (el anterior sin pagar sigue con la regla anterior). */
  soloDesdeHoy?: boolean;
}
export const guardarSueldo = (partyId: number, modalidad: Modalidad, monto: number, extra: DatosSueldoExtra = {}) =>
  api.put(`/admin/planilla/sueldo/${partyId}`, { modalidad, monto, ...extra });
export const crearAjuste = (tipo: 'ADELANTO' | 'DESCUENTO' | 'BONO', datos: { partyId: number; fecha: string; monto: number; motivo: string; categoria?: string }) =>
  api.post(`/admin/planilla/${tipo === 'ADELANTO' ? 'adelantos' : tipo === 'BONO' ? 'bonos' : 'descuentos'}`, datos);
export const anularAjuste = (id: number, motivo: string) => api.post(`/admin/planilla/ajustes/${id}/anular`, { motivo });
export const aprobarExtra = (partyId: number, jornada: string, aprobada: boolean) => api.post('/admin/planilla/extras', { partyId, jornada, aprobada });

// Tarifas especiales por persona (p. ej. domingos desde las 19:00 a una tarifa por hora fija)
export const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** Tramo de un día con tarifa especial: lo que se pagó a la tarifa de la persona desde su hora «desde». */
export interface TarifaEspecialDia { desdeHora: string; tarifaHora: number; horasEspecialesH: number; ganadoEspecial: number }
export interface TarifaEspecialRegla { id: number; diaSemana: number; desdeHora: string; tarifaHora: number; vigenteDesde: string; vigenteHasta: string | null; activa: boolean; nota: string | null }
export interface DatosTarifaEspecial { diaSemana?: number; desdeHora?: string; tarifaHora?: number; vigenteDesde?: string; vigenteHasta?: string; activa?: boolean; nota?: string }
export const listarTarifasEspeciales = (partyId: number) => api.get<{ reglas: TarifaEspecialRegla[] }>(`/admin/planilla/persona/${partyId}/tarifas-especiales`);
export const crearTarifaEspecial = (datos: DatosTarifaEspecial & { partyId: number }) => api.post('/admin/planilla/tarifas-especiales', datos);
export const editarTarifaEspecial = (id: number, datos: DatosTarifaEspecial) => api.put(`/admin/planilla/tarifas-especiales/${id}`, datos);
/** Guarda (o quita) una selección del pago: el servidor la recuerda para el cálculo y para el pago. */
export const seleccionarPlanilla = (partyId: number, fecha: string, tipo: TipoSeleccion, refId: string, activo: boolean) =>
  api.post('/admin/planilla/seleccion', { partyId, fecha, tipo, refId, activo });
/** `confirma`: «Pagar igual» (solo ADMIN, con motivo) y la confirmación de pagar sin descontar créditos anteriores. */
export const pagarPlanilla = (partyId: number, fecha: string, excluirConsumoIds: string[], omitirCuotaIds: string[] = [], omitirRecurrenteIds: string[] = [], incluirConsumoIds: string[] = [], confirma: { pagarIgualMotivo?: string; sinDescontarAnteriores?: boolean; pagarPeriodoEnCursoMotivo?: string } = {}) =>
  api.post('/admin/planilla/pagar', { partyId, fecha, excluirConsumoIds, omitirCuotaIds, omitirRecurrenteIds, incluirConsumoIds, ...confirma });

// Préstamos con cuotas y descuentos recurrentes (Netflix)
export interface CuotaPrestamoApi { id: number; numero: number; monto: number; estado: 'PENDIENTE' | 'DESCONTADA' | 'OMITIDA'; periodoDesde: string | null; periodoHasta: string | null; reprogramada: boolean }
export interface PrestamoApi {
  id: number; monto: number; numCuotas: number; periodicidad: 'SEMANAL' | 'MENSUAL'; montoCuota: number; fechaInicio: string;
  /** Interés mensual del préstamo (0 o ausente = sin intereses). */
  interesPctMensual?: number; capital?: number; interesTotal?: number; interes?: number; total?: number; cuota?: number;
  estado: 'ACTIVO' | 'SALDADO' | 'ANULADO'; motivo: string | null; anuladoMotivo: string | null; saldo: number; cuotas: CuotaPrestamoApi[];
}
export interface RecurrenteApi { id: number; tipo: 'NETFLIX' | 'OTRO'; nombre: string; monto: number; activo: boolean; desde: string; hasta?: string | null; periodicidad?: PeriodicidadDescuento; signo?: 'DESCUENTO' | 'BONO'; valorTipo?: 'MONTO' | 'PORCENTAJE' }
export const listarPrestamos = (partyId: number) => api.get<{ netflixSemanalDefecto: number; prestamos: PrestamoApi[]; recurrentes: RecurrenteApi[] }>(`/admin/planilla/persona/${partyId}/prestamos`);
export const crearPrestamo = (d: { partyId: number; monto: number; numCuotas: number; periodicidad: 'SEMANAL' | 'MENSUAL'; fechaInicio?: string; motivo?: string; interesPctMensual?: number }) => api.post('/admin/planilla/prestamos', d);
export const anularPrestamo = (id: number, motivo: string) => api.post(`/admin/planilla/prestamos/${id}/anular`, { motivo });
export const crearRecurrente = (d: { partyId: number; tipo: 'NETFLIX' | 'OTRO'; nombre?: string; monto?: number; periodicidad?: PeriodicidadDescuento; signo?: 'DESCUENTO' | 'BONO'; valorTipo?: 'MONTO' | 'PORCENTAJE'; desde?: string; hasta?: string }) => api.post('/admin/planilla/recurrentes', d);
export const editarRecurrente = (id: number, d: { nombre?: string; monto?: number; periodicidad?: PeriodicidadDescuento; valorTipo?: 'MONTO' | 'PORCENTAJE'; desde?: string; hasta?: string; activo?: boolean }) => api.put(`/admin/planilla/recurrentes/${id}`, d);
export const reabrirPlanilla = (periodoId: number, motivo: string) => api.post(`/admin/planilla/periodos/${periodoId}/reabrir`, { motivo });

export interface Feriado { id: number; fecha: string; nombre: string; recargo: number; activo: boolean }
export const listarFeriados = (anio?: number) => api.get<Feriado[]>(`/admin/feriados${anio ? `?anio=${anio}` : ''}`);
export const crearFeriado = (d: { fecha: string; nombre: string; recargo: number }) => api.post<Feriado>('/admin/feriados', d);
export const editarFeriado = (id: number, d: Partial<Pick<Feriado, 'nombre' | 'recargo' | 'activo'>>) => api.patch<Feriado>(`/admin/feriados/${id}`, d);

export interface MiGanado {
  conSueldo: boolean;
  modalidad?: Modalidad;
  periodo?: { desde: string; hasta: string };
  estado?: 'ESTIMADO' | 'PAGADO';
  dias?: Array<{ jornada: string; trabajadaH: number; ganado: number; feriado: string | null; recargo: number }>;
  acumulado?: number;
  neto?: number | null;
}
export const miGanado = () => api.get<MiGanado>('/admin/asistencia/mi/ganado');

/** Pagos anteriores de una persona (pagados y reabiertos), con sus cifras congeladas. */
export interface PagoHistorial { id: number; desde: string; hasta: string; estado: string; neto: number; pagadoEn: string; pagadoPor: number; pagadoPorNombre?: string | null; reabiertoEn: string | null; reabiertoMotivo: string | null }
export const historialPagos = (partyId: number) => api.get<PagoHistorial[]>(`/admin/planilla/persona/${partyId}/historial`);

// AFP / ONP (planilla mensual). Los porcentajes viajan como fracción: 0.10 = 10 %.
export interface TasaAfp { codigo: string; nombre: string; aporte: number; comisionFlujo: number; comisionMixta: number; prima: number; activo: boolean }
export interface AfpPersona {
  codigo: string;
  comisionTipo: 'FLUJO' | 'MIXTA';
  asignacionFamiliar: number;
  afProrratear: boolean;
  pctAporte: number | null;
  pctPrima: number | null;
  pctComision: number | null;
  sisPct: number;
}
export const obtenerAfp = (partyId: number) => api.get<{ tasas: TasaAfp[]; afp: AfpPersona | null }>(`/admin/planilla/afp/${partyId}`);
/** codigo null = quitar la AFP de la persona. */
export const guardarAfp = (partyId: number, dto: { codigo: string | null } & Partial<Omit<AfpPersona, 'codigo'>>) => api.put<{ tasas: TasaAfp[]; afp: AfpPersona | null }>(`/admin/planilla/afp/${partyId}`, dto);
export const guardarTasaAfp = (codigo: string, dto: Omit<TasaAfp, 'codigo' | 'nombre'>) => api.put<TasaAfp[]>(`/admin/planilla/afp/tasas/${codigo}`, dto);

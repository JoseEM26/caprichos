import { api } from '../../comun/api';

export interface NivelBono { orden: number; nombre: string; ventaMinima: number; bono: number }
export interface EscalaBono { id: number; nombre: string; diasSemana: number[]; fechas: string[]; activo: boolean; niveles: NivelBono[] }
export type EscalaEditable = Omit<EscalaBono, 'id' | 'niveles'> & { id?: number; niveles: Array<Omit<NivelBono, 'orden'>> };
export type EstadoDiaBono = 'DEFINITIVO' | 'FORZADO' | 'PENDIENTE_CIERRE' | 'EN_CURSO' | 'SIMULADO';
export interface DiaBono { fecha: string; estado: EstadoDiaBono; escala: string | null; nivel: string | null; venta: number; bono: number; motivo: string | null }

export const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const ETIQUETA_ESTADO_DIA: Record<EstadoDiaBono, string> = { DEFINITIVO: 'Definitivo', FORZADO: 'Confirmado por ADMIN', PENDIENTE_CIERRE: 'Pendiente de cierre', EN_CURSO: 'En curso', SIMULADO: 'Simulado (no se paga)' };

const niveles = (v: [number, number, number], b: [number, number, number]) => ['Gold', 'Platinum', 'Diamond'].map((nombre, i) => ({ nombre, ventaMinima: v[i], bono: b[i] }));
/** Punto de partida editable (Kevin los puede cambiar todos): lunes a viernes, sábado y domingo. */
export const ESCALAS_SUGERIDAS: EscalaEditable[] = [
  { nombre: 'Lunes a viernes', diasSemana: [1, 2, 3, 4, 5], fechas: [], activo: true, niveles: niveles([2000, 2500, 3000], [60, 120, 200]) },
  { nombre: 'Sábado', diasSemana: [6], fechas: [], activo: true, niveles: niveles([2200, 2600, 3000], [60, 120, 200]) },
  { nombre: 'Domingo', diasSemana: [0], fechas: [], activo: true, niveles: niveles([3400, 3700, 4000], [60, 120, 200]) },
];

const cuerpo = (e: EscalaEditable) => ({ nombre: e.nombre, diasSemana: e.diasSemana, fechas: e.fechas, activo: e.activo, niveles: e.niveles });

export const listarEscalas = () => api.get<EscalaBono[]>('/admin/bono-rendimiento/escalas');
export const crearEscala = (e: EscalaEditable) => api.post<EscalaBono>('/admin/bono-rendimiento/escalas', cuerpo(e));
export const editarEscala = (id: number, e: EscalaEditable) => api.put<EscalaBono>(`/admin/bono-rendimiento/escalas/${id}`, cuerpo(e));
export const diasDelBono = (desde: string, hasta: string) => api.get<DiaBono[]>(`/admin/bono-rendimiento/dias?desde=${desde}&hasta=${hasta}`);
export const forzarDiaBono = (fecha: string, motivo: string) => api.post<DiaBono>('/admin/bono-rendimiento/dias/forzar', { fecha, motivo });

/** Interruptor del bono (apagado por defecto). SIMULADO = el ADMIN ve el progreso sin pagar ni mostrar la meta al personal. */
export type ModoBono = 'APAGADO' | 'SIMULADO' | 'PRENDIDO';
export interface InterruptorBono { modo: ModoBono; activo: boolean; desde: string | null }
export const estadoBono = () => api.get<InterruptorBono>('/admin/bono-rendimiento/activo');
export const cambiarBono = (modo: ModoBono) => api.put<InterruptorBono>('/admin/bono-rendimiento/activo', { modo });

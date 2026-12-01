import { api } from '../../comun/api';

export type EstadoSaliente = 'PENDIENTE' | 'ENVIANDO' | 'ENVIADO' | 'FALLIDO' | 'DESCARTADO';

export interface SalienteAdmin {
  id: string;
  telefono: string;
  origen: string;
  tipo: string;
  estado: EstadoSaliente;
  intentos: number;
  maxIntentos: number;
  /** Motivo en español para todos los roles. */
  causa?: string | null;
  /** Solo ADMIN: código de Meta y texto original; null para el resto. */
  detalleTecnico?: { codigoMeta: string | null; original: string | null } | null;
  /** Solo ADMIN: «[CLASIFICACION] detalle»; null para el resto. */
  ultimoError: string | null;
  clasificacion: 'PERMANENTE' | 'AGOTADO' | 'TEMPORAL' | null;
  /** Solo códigos de cuenta: si el envío era de registro o de recuperar contraseña. */
  proposito: 'REGISTRO' | 'RECUPERAR' | null;
  /** Lo que Meta aceptó (texto libre o plantilla). Null si no hay registro (pendiente, fallido o simulado). */
  canal: { tipo: string; plantilla: string | null } | null;
  texto: string | null;
  pedidoCodigo: string | null;
  motivoDescarte: string | null;
  creadoEn: string;
  actualizadoEn: string;
  enviadoEn: string | null;
}

export interface ListaSalientes {
  pagina: number;
  limite: number;
  total: number;
  filas: SalienteAdmin[];
}

export interface ResumenSalientes {
  pendientes: number;
  enviando: number;
  enviados: number;
  fallidos: number;
  descartados: number;
  lagSegundos: number;
  lagAlertaMin: number;
  lagAlerta: boolean;
}

export const salientesApi = {
  listar: (estado: string, pagina = 1, origen?: string) => {
    const q = new URLSearchParams({ pagina: String(pagina) });
    if (estado) q.set('estado', estado);
    if (origen) q.set('origen', origen);
    return api.get<ListaSalientes>(`/admin/whatsapp/salientes?${q.toString()}`);
  },
  resumen: () => api.get<ResumenSalientes>('/admin/whatsapp/salientes/resumen'),
  reenviar: (id: string) => api.post(`/admin/whatsapp/salientes/${id}/reenviar`),
  reenviarTodos: () => api.post<{ reenviados: number }>('/admin/whatsapp/salientes/reenviar-todos'),
  descartar: (id: string, motivo: string) => api.post(`/admin/whatsapp/salientes/${id}/descartar`, { motivo }),
};

/** Minutos y segundos legibles del lag, sin emojis. */
export function formatearLag(segundos: number): string {
  if (segundos < 60) return `${segundos} s`;
  const min = Math.floor(segundos / 60);
  return `${min} min`;
}

export const ETIQUETA_ESTADO: Record<EstadoSaliente, string> = {
  PENDIENTE: 'Pendiente',
  ENVIANDO: 'Enviando',
  ENVIADO: 'Enviado',
  FALLIDO: 'Fallido',
  DESCARTADO: 'Descartado',
};

/** Cómo salió el mensaje: texto libre o plantilla (lo que Meta aceptó). */
export function textoCanal(canal: SalienteAdmin['canal']): string {
  if (!canal) return 'no registrado';
  if (canal.tipo === 'TEXTO') return 'texto libre';
  if (canal.tipo === 'PLANTILLA') return `plantilla${canal.plantilla ? ` ${canal.plantilla}` : ''}`;
  return canal.tipo.toLowerCase();
}

export const ETIQUETA_CLASIFICACION: Record<string, string> = {
  PERMANENTE: 'Error permanente: no se reintenta solo',
  AGOTADO: 'Intentos agotados',
  TEMPORAL: 'Error temporal',
};

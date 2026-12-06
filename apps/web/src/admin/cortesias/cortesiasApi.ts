import { api } from '../../comun/api';

/** Motivos de la cortesía (lista corta para auditar). Mismo orden que el servidor. */
export const MOTIVOS_CORTESIA = [
  { codigo: 'CUMPLEANOS', etiqueta: 'Cumpleaños' },
  { codigo: 'CLIENTE_FRECUENTE', etiqueta: 'Cliente frecuente' },
  { codigo: 'ERROR_COCINA', etiqueta: 'Error de cocina' },
  { codigo: 'PRUEBA', etiqueta: 'Prueba' },
  { codigo: 'OTRO', etiqueta: 'Otro' },
] as const;

/** Letras mínimas del motivo al anular una cortesía (igual que en el servidor). */
export const MOTIVO_ANULACION_MINIMO = 5;

export interface DatosCortesia {
  motivo: string;
  nota?: string;
}

export interface RegistrarCortesiaSeparada extends DatosCortesia {
  productoId: string;
  tamanoId?: string;
  saborId?: string;
  cantidad: number;
  pedidoReferenciaId: string;
}

export interface ResumenInformeCortesias {
  desde: string | null;
  hasta: string | null;
  resumen: { registros: number; unidades: number; valorLista: number };
  porMotivo: { codigo: string; motivo: string; registros: number; unidades: number; valorLista: number }[];
  porProducto: { productoId: string; producto: string; registros: number; unidades: number; valorLista: number }[];
  porQuien: { partyId: string; nombre: string; registros: number; unidades: number; valorLista: number }[];
  detalle: {
    id: string;
    creadoEn: string;
    producto: string;
    sabor: string | null;
    cantidad: number;
    valorLista: number;
    motivo: string;
    motivoEtiqueta: string;
    nota: string | null;
    pedido: string | null;
    pedidoReferencia: string | null;
    dadaPor: string;
    autorizadaPor: string | null;
    anulada: boolean;
    motivoAnulacion: string | null;
    /** Cortesía por separado y vigente: se puede anular. */
    anulable: boolean;
  }[];
}

export const cortesiasApi = {
  /** Marca una línea de un pedido no cobrado como cortesía. */
  darEnLinea(pedidoId: string, lineaId: string, datos: DatosCortesia) {
    return api.post(`/admin/pedidos/${pedidoId}/lineas/${lineaId}/cortesia`, datos);
  },

  /** Cortesía por separado, con su pedido de referencia. */
  registrarSeparada(datos: RegistrarCortesiaSeparada) {
    return api.post('/admin/cortesias', datos);
  },

  /** ¿El cliente del pedido ya recibió una cortesía de cumpleaños este año? Solo informa, no bloquea. */
  cumpleanosPrevia(pedidoId: string) {
    return api.get<{ yaRecibio: boolean; fecha: string | null }>(`/admin/cortesias/cumpleanos-previa?pedidoId=${encodeURIComponent(pedidoId)}`);
  },

  /** Anula una cortesía por separado: devuelve el stock. Motivo obligatorio. */
  anular(id: string, motivo: string) {
    return api.post(`/admin/cortesias/${id}/anular`, { motivo });
  },

  /** Informe y listado: rango de fechas (AAAA-MM-DD), motivo y producto opcionales. */
  informe(filtro: { desde?: string; hasta?: string; motivo?: string; productoId?: string }) {
    const params = new URLSearchParams();
    if (filtro.desde) params.set('desde', filtro.desde);
    if (filtro.hasta) params.set('hasta', filtro.hasta);
    if (filtro.motivo) params.set('motivo', filtro.motivo);
    if (filtro.productoId) params.set('productoId', filtro.productoId);
    const qs = params.toString();
    return api.get<ResumenInformeCortesias>(`/admin/informes/cortesias${qs ? `?${qs}` : ''}`);
  },
};

/** Validación común: motivo elegido y nota obligatoria con «Otro». Devuelve el mensaje o null. */
export function errorDatosCortesia(motivo: string, nota: string): string | null {
  if (!MOTIVOS_CORTESIA.some((m) => m.codigo === motivo)) return 'Elige el motivo de la cortesía.';
  if (motivo === 'OTRO' && nota.trim().length === 0) return 'Con el motivo «Otro» escribe una nota.';
  return null;
}

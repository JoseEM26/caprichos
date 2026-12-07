/** Bono por rendimiento diario (funciones puras, sin BD). */

export interface NivelBono {
  orden: number;
  nombre: string;
  ventaMinima: number;
  bono: number;
}

export interface EscalaBono {
  id: number;
  nombre: string;
  /** 0 = domingo … 6 = sábado. */
  diasSemana: number[];
  /** Fechas especiales AAAA-MM-DD: mandan sobre el día de la semana. */
  fechas: string[];
  activo: boolean;
  niveles: NivelBono[];
}

export interface EstadoBono {
  escala: { id: number; nombre: string } | null;
  venta: number;
  nivel: NivelBono | null;
  siguiente: NivelBono | null;
  /** Lo que falta vender para el siguiente nivel (null si ya está en el más alto o no hay escala). */
  falta: number | null;
}

const redondear2 = (n: number) => Math.round(n * 100) / 100;

export const diaSemanaDe = (fecha: string) => new Date(`${fecha}T12:00:00Z`).getUTCDay();

/** Escala de un día: la que lista esa fecha; si no, la que tiene ese día de la semana. Solo escalas activas. */
export function escalaDelDia(fecha: string, escalas: EscalaBono[]): EscalaBono | null {
  const activas = escalas.filter((e) => e.activo && e.niveles.length > 0);
  return activas.find((e) => e.fechas.includes(fecha)) ?? activas.find((e) => e.diasSemana.includes(diaSemanaDe(fecha))) ?? null;
}

/** Nivel más alto cuya venta mínima se alcanzó (el tope es el último nivel) y lo que falta para el siguiente. */
export function estadoDelDia(venta: number, escala: EscalaBono | null): EstadoBono {
  if (!escala) return { escala: null, venta, nivel: null, siguiente: null, falta: null };
  const niveles = [...escala.niveles].sort((a, b) => a.ventaMinima - b.ventaMinima);
  const alcanzados = niveles.filter((n) => venta >= n.ventaMinima);
  const nivel = alcanzados[alcanzados.length - 1] ?? null;
  const siguiente = niveles.find((n) => venta < n.ventaMinima) ?? null;
  return { escala: { id: escala.id, nombre: escala.nombre }, venta, nivel, siguiente, falta: siguiente ? redondear2(siguiente.ventaMinima - venta) : null };
}

/** Valida los niveles de una escala: 1 a 3, montos de venta crecientes y bono >= 0. Devuelve el mensaje o null. */
export function validarNiveles(niveles: Array<{ nombre: string; ventaMinima: number; bono: number }>): string | null {
  if (niveles.length < 1 || niveles.length > 3) return 'Una escala lleva de 1 a 3 niveles';
  for (let i = 0; i < niveles.length; i++) {
    if (!(niveles[i].ventaMinima > 0)) return 'La venta mínima de cada nivel debe ser mayor que 0';
    if (niveles[i].bono < 0) return 'El bono no puede ser negativo';
    if (i > 0 && niveles[i].ventaMinima <= niveles[i - 1].ventaMinima) return 'Cada nivel debe pedir más venta que el anterior';
  }
  return null;
}

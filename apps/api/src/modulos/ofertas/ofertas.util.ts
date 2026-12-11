import { randomBytes } from 'crypto';

/**
 * Retorna la información de fecha, hora y día de la semana correspondiente a America/Lima (UTC-5).
 * Días de la semana según RN-CAP-132: 1 = Lunes .. 7 = Domingo.
 */
export function obtenerAhoraLima(fechaReferencia: Date = new Date()): {
  fechaIso: string;
  horaTexto: string;
  minutosDesdeMedianoche: number;
  diaSemana: number; // 1 = Lunes, 7 = Domingo
} {
  const formateadorFecha = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const fechaIso = formateadorFecha.format(fechaReferencia); // YYYY-MM-DD

  const formateadorHora = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Lima',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const horaTexto = formateadorHora.format(fechaReferencia); // HH:mm:ss

  const partes = horaTexto.split(':');
  const h = parseInt(partes[0] || '0', 10);
  const m = parseInt(partes[1] || '0', 10);
  const minutosDesdeMedianoche = h * 60 + m;

  // Para el día de la semana en Lima:
  const formateadorDia = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima',
    weekday: 'short',
  });
  const diaSemanaTexto = formateadorDia.format(fechaReferencia); // Mon, Tue, Wed, Thu, Fri, Sat, Sun
  const mapaDias: Record<string, number> = {
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
    Sun: 7,
  };
  const diaSemana = mapaDias[diaSemanaTexto] ?? 1;

  return {
    fechaIso,
    horaTexto,
    minutosDesdeMedianoche,
    diaSemana,
  };
}

/**
 * Convierte un campo de hora (@db.Time o string 'HH:mm') a minutos desde la medianoche.
 */
export function horaAMinutos(val: Date | string | null | undefined): number | null {
  if (!val) return null;
  if (val instanceof Date) {
    const h = val.getUTCHours();
    const m = val.getUTCMinutes();
    return h * 60 + m;
  }
  const str = String(val).trim();
  const m = str.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

/** Error de un horario «HH:mm» (formato inválido o desde == hasta); null si está bien. Desde > hasta es válido: ventana nocturna. */
export function errorHorarioOferta(desde?: string | null, hasta?: string | null): string | null {
  const ok = (h: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(h.trim());
  for (const h of [desde, hasta]) if (h && !ok(h)) return 'La hora debe tener formato HH:mm';
  if (desde && hasta && horaAMinutos(desde) === horaAMinutos(hasta)) return 'La hora de inicio y la de fin no pueden ser iguales';
  return null;
}

/**
 * Formatea un valor Date o string a 'HH:mm' para respuestas y comparaciones.
 */
export function formatearHora(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    const h = String(val.getUTCHours()).padStart(2, '0');
    const m = String(val.getUTCMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }
  const str = String(val).trim();
  const m = str.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return str;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

/**
 * Formatea una fecha @db.Date o string a 'YYYY-MM-DD'.
 */
export function formatearFecha(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const str = String(val).trim();
  const m = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : str;
}

/**
 * Canal de oferta que le toca a un pedido o consulta: carta web, Caja, mozo o bot de WhatsApp.
 * ADMIN (caja y mozo juntos) es el valor histórico: al leer cuenta como CAJA y MOZO.
 */
export type CanalOferta = 'CARTA' | 'CAJA' | 'MOZO' | 'BOT';

export function canalOferta(canal: string): CanalOferta {
  const c = (canal ?? '').toUpperCase();
  if (c === 'CARTA' || c === 'WEB') return 'CARTA';
  if (c === 'WHATSAPP' || c === 'BOT') return 'BOT';
  if (c === 'MOZO') return 'MOZO';
  return 'CAJA';
}

/**
 * ¿Los canales guardados de una oferta (o cupón) incluyen este canal? Acepta los valores históricos:
 * ADMIN/LOCAL = CAJA y MOZO, WEB = CARTA, WHATSAPP = BOT. Vacío vale en carta, Caja y mozo, nunca en el bot.
 */
export function ofertaIncluyeCanal(canales: string[] | null | undefined, canal: CanalOferta): boolean {
  const norm = (canales ?? []).map((c) => c.toUpperCase());
  if (norm.length === 0) return canal !== 'BOT';
  if (canal === 'BOT') return norm.includes('BOT') || norm.includes('WHATSAPP');
  if (norm.includes('TODOS')) return true;
  const alias = canal === 'CARTA' ? ['CARTA', 'WEB'] : canal === 'CAJA' ? ['CAJA', 'ADMIN', 'LOCAL'] : ['MOZO', 'ADMIN', 'LOCAL'];
  return norm.some((c) => alias.includes(c));
}

/** ¿Vale en el local (Caja o mozo)? Para listas que no distinguen entre los dos. */
export function ofertaIncluyeLocal(canales: string[] | null | undefined): boolean {
  return ofertaIncluyeCanal(canales, 'CAJA') || ofertaIncluyeCanal(canales, 'MOZO');
}

/** Medios de pago de las promociones por medio (EFECTIVO, YAPE, PLIN, TARJETA, TRANSFERENCIA, PAGO_EN_LINEA). */
export const MEDIOS_OFERTA = ['EFECTIVO', 'YAPE', 'PLIN', 'TARJETA', 'TRANSFERENCIA', 'PAGO_EN_LINEA'] as const;

/**
 * Condición de medio de pago de una oferta. `medios_pago` vacío = cualquier medio.
 * - `medios` sin definir: no se filtra (listas y vistas que aún no conocen el medio).
 * - `medios` definido: el pedido solo califica si TODOS sus medios (pago dividido) están en la lista; sin medios no califica.
 * - `mediosActivos` (los encendidos del canal): la promo cuyo medio está apagado en ese canal no se ofrece ahí.
 */
export function ofertaIncluyeMedios(
  mediosPago: string[] | null | undefined,
  medios?: string[] | null,
  mediosActivos?: string[] | null,
): boolean {
  const cond = (mediosPago ?? []).map((m) => m.toUpperCase());
  if (cond.length === 0) return true;
  if (mediosActivos && !cond.some((m) => mediosActivos.includes(m))) return false;
  if (!medios) return true;
  const usados = medios.map((m) => String(m).toUpperCase());
  return usados.length > 0 && usados.every((m) => cond.includes(m));
}

/** Tipo de pedido al que puede limitarse una oferta (vacío = todos). Un pedido RECOGER/LLEVAR cuenta como «llevar». */
export type ModalidadOferta = 'COMER_LOCAL' | 'LLEVAR' | 'RECOGER' | 'DELIVERY';
export const MODALIDADES_OFERTA: ModalidadOferta[] = ['COMER_LOCAL', 'LLEVAR', 'RECOGER', 'DELIVERY'];

/** Modalidad del pedido (MESA, COMER_LOCAL, RECOGER, RECOJO, LLEVAR, DELIVERY) a la de oferta; undefined si no se conoce. */
export function modalidadOferta(modalidad?: string | null): ModalidadOferta | undefined {
  const m = (modalidad ?? '').toUpperCase();
  if (m === 'MESA' || m === 'COMER_LOCAL' || m === 'LOCAL') return 'COMER_LOCAL';
  if (m === 'LLEVAR') return 'LLEVAR';
  if (m === 'RECOGER' || m === 'RECOJO') return 'RECOGER';
  if (m === 'DELIVERY') return 'DELIVERY';
  return undefined;
}

/** Vacío = todas. Sin modalidad conocida no se descarta nada. Llevar y recoger son lo mismo para el cliente: valen entre sí. */
export function ofertaIncluyeModalidad(modalidades: string[] | null | undefined, modalidad?: string | null): boolean {
  const norm = (modalidades ?? []).map((x) => x.toUpperCase());
  const m = modalidadOferta(modalidad);
  if (norm.length === 0 || !m) return true;
  if (m === 'LLEVAR' || m === 'RECOGER') return norm.includes('LLEVAR') || norm.includes('RECOGER');
  return norm.includes(m);
}

/** Alta de oferta nueva: carta y local siempre; WhatsApp en los tipos que el bot aplica o arma (combos incluidos; cupones no). */
export const TIPOS_OFERTA_BOT_APLICA = ['DESCUENTO', 'LLEVA_PAGA', 'ENVIO_GRATIS', 'COMBO', 'REGALO'] as const;
export function canalesPorDefecto(tipo: string): string[] {
  return (TIPOS_OFERTA_BOT_APLICA as readonly string[]).includes(tipo) ? ['CARTA', 'CAJA', 'MOZO', 'BOT'] : ['CARTA', 'CAJA', 'MOZO'];
}

/**
 * Evalúa si una oferta o descuento está vigente en este momento según:
 * - dias (1..7, RN-CAP-132)
 * - hora_desde (inclusiva) y hora_hasta (exclusiva)
 * - fecha_desde (inclusiva) y fecha_hasta (inclusiva)
 * - canales
 * - limite_usos
 */
export function estaVigente(
  oferta: {
    activo: boolean;
    /** Una archivada nunca se aplica, aunque `activo` siga en true. */
    archivada?: boolean | null;
    dias?: number[] | null;
    hora_desde?: Date | string | null;
    hora_hasta?: Date | string | null;
    fecha_desde?: Date | string | null;
    fecha_hasta?: Date | string | null;
    canales?: string[] | null;
    modalidades?: string[] | null;
    medios_pago?: string[] | null;
    limite_usos?: number | null;
    usos_actuales?: number | null;
  },
  canal?: string,
  ahora?: Date,
  modalidad?: string | null,
): boolean {
  if (!oferta.activo || oferta.archivada) return false;

  if (
    oferta.limite_usos !== null &&
    oferta.limite_usos !== undefined &&
    (oferta.usos_actuales ?? 0) >= oferta.limite_usos
  ) {
    return false;
  }

  const { fechaIso, minutosDesdeMedianoche, diaSemana } = obtenerAhoraLima(ahora);

  // Canal: UNA sola regla para carta, local (caja/mozo) y bot. «TODOS» no incluye WhatsApp: solo cuenta BOT explícito.
  if (canal && !ofertaIncluyeCanal(oferta.canales, canalOferta(canal))) return false;

  // Modalidad del pedido (comer en el local, llevar, recoger, delivery): vacío en la oferta = todas
  if (!ofertaIncluyeModalidad(oferta.modalidades, modalidad)) return false;

  // Ventana nocturna (hora_desde > hora_hasta, p. ej. 22:00 a 02:00): vale de «desde» a 24:00 y de 00:00 a «hasta» (exclusiva).
  // La madrugada cuenta con el día en que EMPEZÓ la ventana: a la 01:00 del sábado rigen los días y la fecha fin del viernes.
  const hDesdeMin = horaAMinutos(oferta.hora_desde);
  const hHastaMin = horaAMinutos(oferta.hora_hasta);
  const nocturna = hDesdeMin !== null && hHastaMin !== null && hDesdeMin > hHastaMin;
  let dia = diaSemana;
  let fecha = fechaIso;
  if (nocturna) {
    if (minutosDesdeMedianoche >= hDesdeMin!) {
      // tramo de la noche: es el día de hoy
    } else if (minutosDesdeMedianoche < hHastaMin!) {
      dia = diaSemana === 1 ? 7 : diaSemana - 1;
      fecha = new Date(new Date(`${fechaIso}T00:00:00.000Z`).getTime() - 86400000).toISOString().slice(0, 10);
    } else {
      return false;
    }
  }

  // Validar días de la semana
  if (oferta.dias && oferta.dias.length > 0 && oferta.dias.length < 7) {
    if (!oferta.dias.includes(dia)) {
      return false;
    }
  }

  // Validar fechas (ambas inclusivas)
  const fDesde = formatearFecha(oferta.fecha_desde);
  if (fDesde && fecha < fDesde) {
    return false;
  }
  const fHasta = formatearFecha(oferta.fecha_hasta);
  if (fHasta && fecha > fHasta) {
    return false;
  }

  // Validar horas (desde inclusiva, hasta exclusiva)
  if (nocturna) {
    // ya resuelta arriba
  } else if (hDesdeMin !== null && hHastaMin !== null) {
    if (minutosDesdeMedianoche < hDesdeMin || minutosDesdeMedianoche >= hHastaMin) {
      return false;
    }
  } else if (hDesdeMin !== null) {
    if (minutosDesdeMedianoche < hDesdeMin) {
      return false;
    }
  } else if (hHastaMin !== null) {
    if (minutosDesdeMedianoche >= hHastaMin) {
      return false;
    }
  }

  return true;
}

/** UNA sola función de aplicabilidad: activa, usos, canal, modalidad, días, horas y fechas. */
export function ofertaAplicaA(
  oferta: Parameters<typeof estaVigente>[0],
  ctx: { canal?: string; modalidad?: string | null; fecha?: Date; medios?: string[] | null; mediosActivos?: string[] | null } = {},
): boolean {
  return estaVigente(oferta, ctx.canal, ctx.fecha, ctx.modalidad) && ofertaIncluyeMedios(oferta.medios_pago, ctx.medios, ctx.mediosActivos);
}

/**
 * Genera un código aleatorio para cupón emitido no correlativo e impredecible (RN-CAP-133).
 * Ejemplo: base 'VUELVE15' -> 'V15-K7M2QX' o 'VUELVE15-K7M2QX'.
 */
export function generarCodigoCuponUnico(codigoBase: string): string {
  const caracteres = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // Excluye 0, 1, I, O para evitar confusión al leerlo impreso
  let sufijo = '';
  const bytes = randomBytes(6);
  for (let i = 0; i < 6; i++) {
    sufijo += caracteres[bytes[i] % caracteres.length];
  }
  const baseLimpia = codigoBase.trim().toUpperCase();
  return `${baseLimpia}-${sufijo}`;
}

/** Categorías a las que alcanza una oferta: la lista nueva o, en filas antiguas, la categoría única. */
export function categoriasAlcance(o: {
  alcance_categoria_ids?: bigint[] | null;
  alcance_categoria_id?: bigint | null;
}): bigint[] {
  if (o.alcance_categoria_ids?.length) return o.alcance_categoria_ids;
  return o.alcance_categoria_id ? [o.alcance_categoria_id] : [];
}

/** Ids de categoría que manda el admin (lista o id único), sin repetidos ni vacíos. */
export function idsCategoriaDto(dto: { alcanceCategoriaIds?: (string | number)[] | null; alcanceCategoriaId?: string | number | null }): bigint[] {
  const crudos = dto.alcanceCategoriaIds ?? (dto.alcanceCategoriaId ? [dto.alcanceCategoriaId] : []);
  return [...new Set(crudos.filter((x) => x !== '' && x !== null && x !== undefined).map((x) => String(x)))].map((x) => BigInt(x));
}

/** Horario del cupón con la misma regla de vigencia que las ofertas. Sin horario vale siempre. */
export function cuponEnHorario(cupon: any, ahora: Date): boolean {
  return estaVigente(
    {
      activo: true,
      dias: cupon.dias,
      hora_desde: cupon.hora_desde,
      hora_hasta: cupon.hora_hasta,
      fecha_desde: cupon.fecha_desde,
      fecha_hasta: cupon.fecha_hasta,
    },
    undefined,
    ahora,
  );
}

/**
 * Las partes de un combo son líneas hijas (linea_combo_id) para cocina y stock. La cuenta, los comprobantes,
 * los tickets y los conteos de productos usan solo la madre: esto las deja fuera.
 */
export function lineasDeCuenta<T>(lineas: T[]): T[] {
  return lineas.filter((l) => (l as { linea_combo_id?: unknown }).linea_combo_id == null);
}

/**
 * Lo que va al comprobante electrónico y al PDF: la cuenta sin las partes de combo y SIN las cortesías ni los regalos de promo (un regalo con extras cobrados sí entra, por lo que se cobró)
 * (una cortesía o un regalo no es venta: no entra a SUNAT ni a la boleta; el total del pedido ya los excluye).
 */
export function lineasParaComprobante<T>(lineas: T[]): T[] {
  // Un regalo de promo tampoco es venta: sale a S/ 0 y SUNAT pide marcar los gratuitos de otra forma (códigos 11-16), así que no se declara
  return lineasDeCuenta(lineas).filter((l) => !(l as { es_cortesia?: boolean }).es_cortesia && !((l as { es_regalo?: boolean }).es_regalo && !(Number((l as { subtotal?: unknown }).subtotal) > 0)));
}

/**
 * Nombre del combo al que pertenece una línea (cocina, despacho y etiquetas): el de su línea madre
 * («CAPRIKIDS»), o el de la nota «Combo: …» si la madre no viene. Null si la línea no es parte de un combo.
 */
export function nombreComboDeLinea(
  l: { linea_combo_id?: unknown; nota?: string | null },
  todas: Array<{ id?: unknown; nombre?: string | null }>,
): string | null {
  if (l.linea_combo_id == null) return null;
  const madre = todas.find((m) => m.id != null && String(m.id) === String(l.linea_combo_id));
  const nombre = (madre?.nombre ?? '').trim();
  if (nombre) return nombre;
  const deNota = (l.nota ?? '').split(' · ').map((t) => t.trim()).find((t) => /^combo:/i.test(t));
  return deNota ? deNota.replace(/^combo:\s*/i, '').trim() || null : null;
}

/** La nota sin el trozo «Combo: …» (el combo ya sale en su propia insignia). */
export function notaSinCombo(nota: string | null | undefined): string | null {
  const t = (nota ?? '').split(' · ').map((x) => x.trim()).filter((x) => x && !/^combo:/i.test(x)).join(' · ');
  return t || null;
}

/**
 * Nota que debe ver quien prepara una línea. La nota que escribe el cliente va en la línea MADRE del combo
 * (sin área: cocina solo ve las hijas), así que cada parte hereda los trozos de la nota de su madre que no trae ya.
 */
export function notaDeLinea(
  l: { linea_combo_id?: unknown; nota?: string | null },
  todas: Array<{ id?: unknown; nota?: string | null }>,
): string | null {
  const propia = (l.nota ?? '').trim();
  if (l.linea_combo_id == null) return propia || null;
  const madre = todas.find((m) => m.id != null && String(m.id) === String(l.linea_combo_id));
  const trozos = propia ? propia.split(' · ') : [];
  for (const t of (madre?.nota ?? '').split(' · ').map((x) => x.trim()).filter(Boolean)) if (!trozos.includes(t)) trozos.push(t);
  return trozos.join(' · ') || null;
}

/**
 * Celular del cliente en Caja, mozo y delivery admin.
 * Acepta: 9 dígitos peruanos que empiezan con 9 (espacios y guiones se ignoran), o un número internacional
 * escrito con «+» y código de país (8 a 15 dígitos en total, p. ej. +52 81 1037 9342). +51 se guarda como
 * celular peruano de 9 dígitos. Canónico: '9########' (peruano) o '+' + dígitos con código (extranjero).
 * Null si no es válido. Carta pública, chatbot y cuentas siguen con su propia regla (9 dígitos peruanos).
 */
export function celularCajaCanonico(raw: string | null | undefined): string | null {
  const t = String(raw ?? '').trim();
  if (!t || /[^\d\s\-()+]/.test(t) || t.slice(1).includes('+')) return null;
  const digitos = t.replace(/\D/g, '');
  if (!t.startsWith('+')) {
    const nacional = digitos.length === 11 && digitos.startsWith('51') ? digitos.slice(2) : digitos;
    return /^9\d{8}$/.test(nacional) && nacional !== '999999999' ? nacional : null;
  }
  if (!/^[1-9]\d{7,14}$/.test(digitos)) return null;
  if (digitos.startsWith('51')) {
    const nacional = digitos.slice(2);
    return /^9\d{8}$/.test(nacional) && nacional !== '999999999' ? nacional : null;
  }
  return `+${digitos}`;
}

/** Dígitos que se guardan en cliente_telefono: sin «+», con código de país si es extranjero. */
export function digitosCelularCaja(canonico: string): string {
  return canonico.replace(/\D/g, '');
}

/** Un celular extranjero (canónico con «+») no tiene cuenta ni puntos: solo es contacto del pedido. */
export function esCelularExtranjero(canonico: string | null | undefined): boolean {
  return !!canonico && canonico.startsWith('+');
}

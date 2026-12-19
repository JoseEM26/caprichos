import { celularAlEscribir } from '../../../comun/celular';

export const MENSAJE_CELULAR_CAJA =
  'Celular peruano de 9 dígitos que empieza con 9, o internacional con + y código de país';

/**
 * Celular del cliente en Caja y mozo (nuevo pedido y edición). Espejo de apps/api/src/modulos/clientes/celular-caja.util.ts.
 * Acepta: 9 dígitos peruanos que empiezan con 9, o un número internacional con «+» y código de país (8 a 15 dígitos).
 * Devuelve la forma canónica: '9########' (peruano) o '+' + dígitos (extranjero). Null si no es válido.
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

/** Al escribir: con «+» se deja pasar el código de país (hasta 15 dígitos); si no, la regla de siempre (9 dígitos). */
export function celularCajaAlEscribir(texto: string): string {
  const t = texto.trimStart();
  if (t.startsWith('+')) return `+${t.slice(1).replace(/\D/g, '').slice(0, 15)}`;
  return celularAlEscribir(texto);
}

/** Lo que guardó el pedido (solo dígitos; extranjero con su código) a la forma que muestra el campo. */
export function celularGuardadoAEditable(guardado: string | null | undefined): string {
  const s = String(guardado ?? '').trim();
  if (!/^\+?[\d\s()-]+$/.test(s)) return s;
  const d = s.replace(/\D/g, '');
  if (/^(51)?9\d{8}$/.test(d)) return d.slice(-9);
  if (d.length >= 8 && d.length <= 15) return `+${d}`;
  return s;
}

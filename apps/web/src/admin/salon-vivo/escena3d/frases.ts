/**
 * Frases de Capri y de los meseros (funciones puras de texto). Solo dicen lo que existe en los datos:
 * nombre de pila del cliente y nombre real del producto; nada de cumpleaños ni datos inventados.
 */
import type { LineaVivo } from '../salonVivoApi';

/** Nombre de pila: primera palabra. Un texto con pinta de teléfono o documento (5 o más dígitos) no se muestra. */
export function primerNombre(s: string | null | undefined): string | null {
  const t = (s ?? '').trim();
  if (!t || /\d{5,}/.test(t)) return null;
  return t.split(/\s+/)[0];
}

/** Producto principal del pedido: la línea con más unidades (en empate, la primera). */
export function productoPrincipal(lineas: LineaVivo[] | null | undefined): LineaVivo | null {
  let mejor: LineaVivo | null = null;
  for (const l of lineas ?? []) if (l.nombre && l.cantidad > 0 && (!mejor || l.cantidad > mejor.cantidad)) mejor = l;
  return mejor;
}

const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** «¡Aquí tienes tu Frappé Oreo, Lucía!»; sin producto o sin nombre, solo lo que haya. */
export function fraseEntrega(cliente: string | null | undefined, lineas: LineaVivo[] | null | undefined): string {
  const n0 = primerNombre(cliente);
  const nombre = n0 && !n0.includes('*') ? n0 : null; // nombre enmascarado (A**): no se dice en voz alta ni en la frase
  const p = productoPrincipal(lineas);
  if (p) return `¡Aquí tienes tu ${p.nombre}${nombre ? ', ' + nombre : ''}!`;
  return `¡Aquí tienes${nombre ? ', ' + nombre : ''}! Gracias 💛`;
}

/** «Su waffle ya casi sale» / «Su waffle y 2 más ya casi salen»; null si no hay detalle del pedido. */
export function fraseEspera(lineas: LineaVivo[] | null | undefined): string | null {
  const p = productoPrincipal(lineas);
  if (!p) return null;
  const otras = (lineas ?? []).reduce((n, l) => n + Math.max(0, l.cantidad), 0) - 1;
  return otras > 0 ? `Su ${minuscula(p.nombre)} y ${otras} más ya casi salen` : `Su ${minuscula(p.nombre)} ya casi sale`;
}

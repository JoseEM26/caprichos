import type { OfertaItem } from './ofertasApi';

/**
 * Textos de la promo «Regalo por compra» (admin y carta): «Compra 6 × Donas → regalo: Frappé o Cappuccino · + delivery gratis · hasta 22:00».
 */

/** Lo que hay que comprar: «Compra 6 × Donas», «Compra 6 × Donas o Galletas», «Compra s/ 60 de total», o ambos con «o». */
export function textoCompra(o: OfertaItem): string {
  const lleva = Number(o.lleva) || 0;
  const minima = Number(o.compraMinima) || 0;
  const cosas = o.alcanceProductoId
    ? `${lleva} × ${o.productoNombre || 'producto'}`
    : (o.categoriasNombres?.length ? `${lleva} × ${o.categoriasNombres.join(' o ')}` : '');
  if (cosas && minima > 0) return `Compra ${cosas} o s/ ${minima} de total`;
  if (cosas) return `Compra ${cosas}`;
  return `Compra s/ ${minima} de total`;
}

/** Lo que se regala: «Frappé o Cappuccino», o «2 × Frappé» si son varias unidades. */
export function textoRegalo(o: OfertaItem): string {
  const nombres = (o.regaloProductos ?? []).map((p) => p.nombre).join(' o ') || 'un producto';
  const cant = Number(o.regaloCantidad) || 1;
  return cant > 1 ? `${cant} × ${nombres}` : nombres;
}

/** Resumen de una oferta REGALO para la lista del admin y la carta. */
export function resumenRegalo(o: OfertaItem): string {
  const partes = [`${textoCompra(o)} → regalo: ${textoRegalo(o)}`];
  if (o.incluyeEnvioGratis) partes.push('+ delivery gratis');
  if (o.horaHasta) partes.push(`hasta ${o.horaHasta}`);
  return partes.join(' · ');
}

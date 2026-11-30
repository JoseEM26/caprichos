import type { OfertaItem } from './ofertasApi';

/**
 * Textos de la promo «Regalo por compra» (admin y carta): «Compra 6 × Donas → regalo: Frappé o Cappuccino · + delivery gratis · hasta 22:00».
 */

type CategoriaNombre = { id: string; nombre: string };

/** Une con comas y «o» antes del último: «a», «a o b», «a, b o c». */
export function unirLista(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} o ${items[items.length - 1]}`;
}

/** Lo que hay que comprar: «Compra 6 × Donas», «Compra 6 × Donas o Galletas», «Compra s/ 60 de total», o ambos con «o». */
export function textoCompra(o: OfertaItem): string {
  const lleva = Number(o.lleva) || 0;
  const minima = Number(o.compraMinima) || 0;
  // Con presentación: «Compra 1 × Media docena de Donas»
  const cosas = o.alcanceProductoId
    ? `${lleva} × ${o.alcanceTamanoNombre ? `${o.alcanceTamanoNombre} de ` : ''}${o.productoNombre || 'producto'}`
    : (o.categoriasNombres?.length ? `${lleva} × ${o.categoriasNombres.join(' o ')}` : '');
  if (cosas && minima > 0) return `Compra ${cosas} o s/ ${minima} de total`;
  if (cosas) return `Compra ${cosas}`;
  return `Compra s/ ${minima} de total`;
}

/** Nombres de las categorías de regalo de la oferta que se conocen (las que no están en la lista no salen). */
function nombresCategoriasRegalo(o: OfertaItem, categorias: CategoriaNombre[]): string[] {
  return (o.regaloCategoriaIds ?? [])
    .map((id) => categorias.find((c) => String(c.id) === String(id))?.nombre)
    .filter((n): n is string => !!n);
}

/**
 * Lo que se regala: «Frappé o Cappuccino», «Frappé, Cappuccino o una de Bebidas», «una de Bebidas»
 * (o «una categoría» si no se conoce el nombre). Con varias unidades, «2 × Frappé».
 */
export function textoRegalo(o: OfertaItem, categorias: CategoriaNombre[] = []): string {
  const ids = o.regaloCategoriaIds ?? [];
  let nombres: string;
  if (ids.length > 0) {
    const nomsCat = nombresCategoriasRegalo(o, categorias);
    const cat = nomsCat.length ? `una de ${unirLista(nomsCat)}` : 'una categoría';
    const prods = (o.regaloProductoIds ?? [])
      .map((id) => o.regaloProductos?.find((p) => String(p.id) === String(id))?.nombre)
      .filter((n): n is string => !!n);
    nombres = unirLista([...prods, cat]);
  } else {
    nombres = unirLista((o.regaloProductos ?? []).map((p) => p.nombre)) || 'un producto';
  }
  const cant = Number(o.regaloCantidad) || 1;
  return cant > 1 ? `${cant} × ${nombres}` : nombres;
}

/** Texto del cliente en la carta cuando el regalo sale de una categoría: «Elige tu regalo de la categoría Bebidas». */
export function textoElegirRegalo(o: OfertaItem, categorias: CategoriaNombre[] = []): string {
  const nombres = nombresCategoriasRegalo(o, categorias);
  return nombres.length ? `Elige tu regalo de la categoría ${unirLista(nombres)}` : 'Elige tu regalo';
}

/** Resumen de una oferta REGALO para la lista del admin y la carta. */
export function resumenRegalo(o: OfertaItem, categorias: CategoriaNombre[] = []): string {
  const partes = [`${textoCompra(o)} → regalo: ${textoRegalo(o, categorias)}`];
  if (o.incluyeEnvioGratis) partes.push('+ delivery gratis');
  if (o.independiente) partes.push('promo independiente');
  if (o.horaHasta) partes.push(`hasta ${o.horaHasta}`);
  return partes.join(' · ');
}

import type { OfertaItem } from '../admin/ofertas/ofertasApi';
import { textoCompra, textoRegalo, unirLista } from '../admin/ofertas/regaloTextos';
import type { CategoriaCarta, LineaCarrito, ProductoCarta, TamanoCarta } from './tipos';

/**
 * Promo «Regalo por compra» en la carta. La regla es la del servidor: cumple si las unidades del alcance
 * llegan a `lleva`, o si el subtotal llega a `compraMinima` (basta cumplir una de las dos que estén definidas).
 *
 * Campos nuevos del contrato con la API (todos opcionales, la API los trae en la oferta REGALO):
 * - `alcanceTamanoValorId`: la presentación exigida (p. ej. «Media docena»); null = cualquier tamaño.
 * - `independiente`: la promo se pide como paquete desde la carta. Solo cuentan las líneas marcadas con su `ofertaId`
 *   y no se activa por monto ni por las unidades sueltas del mismo producto.
 */
export type OfertaCarta = OfertaItem & {
  alcanceTamanoValorId?: string | null;
  alcanceTamanoNombre?: string | null;
  independiente?: boolean;
};

export interface ProductoRegalo { id: string; nombre: string }

export interface RegaloCumplido {
  oferta: OfertaCarta;
  productos: ProductoRegalo[];
}

/** Valor de tamaño (TAMANO) de una línea del carrito, buscado en la carta; null si no tiene tamaño o la carta no lo trae. */
export function tamanoValorDeLinea(linea: LineaCarrito, categorias: CategoriaCarta[]): string | null {
  if (!linea.tamanoId) return null;
  for (const c of categorias) {
    const p = (c.productos || []).find((x) => String(x.id) === String(linea.productoId));
    if (p) {
      const t = p.tamanos.find((x) => String(x.id) === String(linea.tamanoId));
      return t?.tamanoValorId ? String(t.tamanoValorId) : null;
    }
  }
  return null;
}

/** Unidades (presentaciones con tamaño) del carrito que cuentan para el alcance de la oferta. */
export function unidadesDelAlcance(o: OfertaCarta, lineas: LineaCarrito[], categorias: CategoriaCarta[]): number {
  const prods = o.alcanceProductoId
    ? new Set([String(o.alcanceProductoId)])
    : new Set(
        categorias
          .filter((c) => (o.alcanceCategoriaIds?.length ? o.alcanceCategoriaIds : o.alcanceCategoriaId ? [o.alcanceCategoriaId] : []).map(String).includes(String(c.id)))
          .flatMap((c) => (c.productos || []).map((p) => String(p.id))),
      );
  const valor = o.alcanceTamanoValorId ? String(o.alcanceTamanoValorId) : null;
  return lineas
    .filter(
      (l) =>
        prods.has(String(l.productoId)) &&
        (!valor || tamanoValorDeLinea(l, categorias) === valor) &&
        (!o.independiente || String(l.ofertaId ?? '') === String(o.id)),
    )
    .reduce((acc, l) => acc + l.cantidad, 0);
}

/** Vigente para la carta: activa, visible y con al menos un regalo. */
function regaloVigente(o: OfertaCarta): boolean {
  return o.tipo === 'REGALO' && o.activo !== false && o.visibleCarta !== false && o.vigenteAhora !== false && (o.regaloProductos?.length ?? 0) > 0;
}

/** La primera promo REGALO vigente que el carrito cumple, con sus productos de regalo. */
export function regaloCumplido(ofertas: OfertaCarta[], lineas: LineaCarrito[], subtotal: number, categorias: CategoriaCarta[]): RegaloCumplido | null {
  for (const o of ofertas) {
    if (!regaloVigente(o)) continue;
    const lleva = Number(o.lleva) || 0;
    const minima = Number(o.compraMinima) || 0;
    const porUnidades = lleva > 0 && unidadesDelAlcance(o, lineas, categorias) >= lleva;
    // Una promo independiente solo se activa por su paquete, nunca por monto
    const porMonto = !o.independiente && minima > 0 && subtotal >= minima;
    if (porUnidades || porMonto) return { oferta: o, productos: o.regaloProductos ?? [] };
  }
  return null;
}

/** ¿Hay delivery gratis por promo? Un regalo cumplido con incluyeEnvioGratis, o un combo en el carrito que lo incluye. */
export function promoDeliveryGratis(ofertas: OfertaCarta[], lineas: LineaCarrito[], subtotal: number, categorias: CategoriaCarta[]): boolean {
  if (regaloCumplido(ofertas, lineas, subtotal, categorias)?.oferta.incluyeEnvioGratis) return true;
  return lineas.some((l) => l.ofertaId && ofertas.find((o) => String(o.id) === String(l.ofertaId))?.incluyeEnvioGratis === true);
}

/** Lo que hay que pedir de la promo, con su presentación: «Media docena de Donas» o «Donas». */
function nombreAlcance(o: OfertaCarta): string {
  const producto = o.productoNombre || o.categoriasNombres?.join(' o ') || 'producto';
  return o.alcanceTamanoNombre ? `${o.alcanceTamanoNombre} de ${producto}` : producto;
}

/** «Compra 6 × Donas» o, con presentación exigida, «Compra 1 × Media docena de Donas». */
function textoCompraCarta(o: OfertaCarta): string {
  if (!o.alcanceTamanoNombre) return textoCompra(o);
  return `Compra ${Number(o.lleva) || 0} × ${nombreAlcance(o)}`;
}

/**
 * Aviso de «te falta poco» para el regalo: a 2 unidades o menos (o S/ 20 o menos de compra mínima).
 * Null si no falta poco o ya cumple. Las promos independientes no se completan solas: no avisan.
 */
export function avisoRegaloFaltaPoco(ofertas: OfertaCarta[], lineas: LineaCarrito[], subtotal: number, categorias: CategoriaCarta[]): string | null {
  if (lineas.length === 0 || subtotal <= 0) return null;
  for (const o of ofertas) {
    if (!regaloVigente(o) || o.independiente || regaloCumplido([o], lineas, subtotal, categorias)) continue;
    const regalos = textoRegalo(o, categorias);
    const lleva = Number(o.lleva) || 0;
    const minima = Number(o.compraMinima) || 0;
    if (lleva > 0) {
      const falta = lleva - unidadesDelAlcance(o, lineas, categorias);
      if (falta > 0 && falta <= 2) {
        // Con presentación: «Agrega 1 Media docena de Donas»; sin ella: «Agrega 2 más de Donas»
        const cuanto = o.alcanceTamanoNombre ? `${falta} ${nombreAlcance(o)}` : `${falta} más de ${nombreAlcance(o)}`;
        return `Agrega ${cuanto} y te regalamos ${regalos}`;
      }
    }
    if (minima > 0) {
      const falta = Number((minima - subtotal).toFixed(2));
      if (falta > 0 && falta <= 20) {
        const faltaTxt = Number.isInteger(falta) ? String(falta) : falta.toFixed(2);
        return `Agrega S/ ${faltaTxt} y te regalamos ${regalos}`;
      }
    }
  }
  return null;
}

/** Texto de la promo para la tarjeta de la carta: «Compra 6 × Donas y llévate de regalo: Frappé o Cappuccino». */
export function textoRegaloTarjeta(o: OfertaCarta, categorias: CategoriaCarta[] = []): string {
  return `${textoCompraCarta(o)} y llévate de regalo: ${textoRegalo(o, categorias)}`;
}

/** Paquete de una promo independiente: «1 × Media docena de Donas». */
export function textoPaquete(o: OfertaCarta): string {
  return `${Number(o.lleva) || 1} × ${nombreAlcance(o)}`;
}

/** Producto completo de la carta (foto, tamaños) con el nombre de su categoría; null si ya no está en la carta. */
export function productoDeCarta(categorias: CategoriaCarta[], productoId: string): { producto: ProductoCarta; categoria: string } | null {
  for (const c of categorias) {
    const producto = (c.productos ?? []).find((p) => String(p.id) === String(productoId));
    if (producto) return { producto, categoria: c.nombre ?? '' };
  }
  return null;
}

/** La presentación más barata del producto: es la que incluye el regalo. Null si no tiene tamaños. */
export function tamanoMasBarato(p: ProductoCarta): TamanoCarta | null {
  if (!p.tamanos?.length) return null;
  return p.tamanos.reduce((m, t) => (Number(t.precio) < Number(m.precio) ? t : m));
}

/** Categorías de bebida: su regalo se pide con el nombre de quien la toma (misma lista que la carta). */
export const CATEGORIAS_BEBIDA = ['FRAPPES', 'ICED', 'FROZEN', 'CALIENTES'];

/** Nombres reales de las categorías de regalo de la oferta (solo las que la carta conoce). */
export function categoriasDeRegalo(o: OfertaCarta, categorias: CategoriaCarta[]): string[] {
  return (o.regaloCategoriaIds ?? []).map((id) => categorias.find((c) => String(c.id) === String(id))?.nombre).filter((n): n is string => !!n);
}

/** Qué se elige, con los nombres reales: «Elige 1 bebida de la categoría FRAPPES o CALIENTES», «Elige 1 de estos productos», «… o de la categoría X». */
export function textoQueElige(o: OfertaCarta, categorias: CategoriaCarta[]): string {
  if (!o.regaloCategoriaIds?.length) return 'Elige 1 de estos productos';
  const cats = categoriasDeRegalo(o, categorias);
  const nombres = cats.length ? unirLista(cats) : 'del regalo';
  if (o.regaloProductoIds?.length) return `Elige 1 de estos productos o de la categoría ${nombres}`;
  const bebidas = cats.length > 0 && cats.every((n) => CATEGORIAS_BEBIDA.includes(n.toUpperCase()));
  return bebidas ? `Elige 1 bebida de la categoría ${nombres}` : `Elige 1 producto de la categoría ${nombres}`;
}

/** Presentación que lleva el regalo de ese producto: la fijada por la promo o, si no hay, la más barata. Null si es libre o sin tamaños. */
export function tamanoDeRegalo(p: ProductoCarta, o?: Pick<OfertaCarta, 'regaloTamanoValorId' | 'regaloTamanoLibre'> | null): TamanoCarta | null {
  if (o?.regaloTamanoLibre) return null;
  const fijo = o?.regaloTamanoValorId ? p.tamanos?.find((t) => String(t.tamanoValorId) === String(o.regaloTamanoValorId)) : undefined;
  return fijo ?? tamanoMasBarato(p);
}

/** Presentación que incluye el regalo: «Incluye la presentación más pequeña (Regular 12 oz) sin costo. …». */
export function textoPresentacionRegalo(productos: ProductoCarta[], o?: Pick<OfertaCarta, 'regaloTamanoValorId' | 'regaloTamanoNombre' | 'regaloTamanoLibre'> | null): string {
  if (o?.regaloTamanoLibre) return 'Elige el tamaño que quieras, sin costo. Los extras se piden aparte como un producto normal.';
  const resto = 'Otro tamaño o extras se piden aparte como un producto normal.';
  const nombres = [...new Set(productos.map((p) => tamanoDeRegalo(p, o)?.nombre).filter((n): n is string => !!n))];
  if (nombres.length === 0) return 'Los extras se piden aparte como un producto normal.';
  const cual = nombres.length === 1 ? ` (${nombres[0]})` : ' de cada producto';
  const que = o?.regaloTamanoValorId ? 'la presentación indicada' : 'la presentación más pequeña';
  return `Incluye ${que}${cual} sin costo. ${resto}`;
}

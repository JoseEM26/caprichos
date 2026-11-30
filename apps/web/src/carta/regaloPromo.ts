import type { OfertaItem } from '../admin/ofertas/ofertasApi';
import { textoCompra, textoRegalo } from '../admin/ofertas/regaloTextos';
import type { CategoriaCarta, LineaCarrito } from './tipos';

/**
 * Promo «Regalo por compra» en la carta. La regla es la del servidor: cumple si las unidades del alcance
 * llegan a `lleva`, o si el subtotal llega a `compraMinima` (basta cumplir una de las dos que estén definidas).
 */

export interface ProductoRegalo { id: string; nombre: string }

export interface RegaloCumplido {
  oferta: OfertaItem;
  productos: ProductoRegalo[];
}

/** Unidades del carrito que cuentan para el alcance de la oferta (producto o categorías). */
export function unidadesDelAlcance(o: OfertaItem, lineas: LineaCarrito[], categorias: CategoriaCarta[]): number {
  if (o.alcanceProductoId) {
    const id = String(o.alcanceProductoId);
    return lineas.filter((l) => String(l.productoId) === id).reduce((acc, l) => acc + l.cantidad, 0);
  }
  const ids = (o.alcanceCategoriaIds?.length ? o.alcanceCategoriaIds : o.alcanceCategoriaId ? [o.alcanceCategoriaId] : []).map(String);
  if (ids.length === 0) return 0;
  const prods = new Set(
    categorias.filter((c) => ids.includes(String(c.id))).flatMap((c) => (c.productos || []).map((p) => String(p.id))),
  );
  return lineas.filter((l) => prods.has(String(l.productoId))).reduce((acc, l) => acc + l.cantidad, 0);
}

/** Vigente para la carta: activa, visible y con al menos un regalo. */
function regaloVigente(o: OfertaItem): boolean {
  return o.tipo === 'REGALO' && o.activo !== false && o.visibleCarta !== false && o.vigenteAhora !== false && (o.regaloProductos?.length ?? 0) > 0;
}

/** La primera promo REGALO vigente que el carrito cumple, con sus productos de regalo. */
export function regaloCumplido(ofertas: OfertaItem[], lineas: LineaCarrito[], subtotal: number, categorias: CategoriaCarta[]): RegaloCumplido | null {
  for (const o of ofertas) {
    if (!regaloVigente(o)) continue;
    const lleva = Number(o.lleva) || 0;
    const minima = Number(o.compraMinima) || 0;
    const porUnidades = lleva > 0 && unidadesDelAlcance(o, lineas, categorias) >= lleva;
    const porMonto = minima > 0 && subtotal >= minima;
    if (porUnidades || porMonto) return { oferta: o, productos: o.regaloProductos ?? [] };
  }
  return null;
}

/** ¿Hay delivery gratis por promo? Un regalo cumplido con incluyeEnvioGratis, o un combo en el carrito que lo incluye. */
export function promoDeliveryGratis(ofertas: OfertaItem[], lineas: LineaCarrito[], subtotal: number, categorias: CategoriaCarta[]): boolean {
  if (regaloCumplido(ofertas, lineas, subtotal, categorias)?.oferta.incluyeEnvioGratis) return true;
  return lineas.some((l) => l.ofertaId && ofertas.find((o) => String(o.id) === String(l.ofertaId))?.incluyeEnvioGratis === true);
}

/**
 * Aviso de «te falta poco» para el regalo: a 2 unidades o menos (o S/ 20 o menos de compra mínima).
 * Null si no falta poco o ya cumple.
 */
export function avisoRegaloFaltaPoco(ofertas: OfertaItem[], lineas: LineaCarrito[], subtotal: number, categorias: CategoriaCarta[]): string | null {
  if (lineas.length === 0 || subtotal <= 0) return null;
  for (const o of ofertas) {
    if (!regaloVigente(o) || regaloCumplido([o], lineas, subtotal, categorias)) continue;
    const regalos = textoRegalo(o, categorias);
    const lleva = Number(o.lleva) || 0;
    const minima = Number(o.compraMinima) || 0;
    if (lleva > 0) {
      const falta = lleva - unidadesDelAlcance(o, lineas, categorias);
      const alcance = o.productoNombre || o.categoriasNombres?.join(' o ') || 'producto';
      if (falta > 0 && falta <= 2) return `Agrega ${falta} más de ${alcance} y te regalamos ${regalos}`;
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
export function textoRegaloTarjeta(o: OfertaItem, categorias: CategoriaCarta[] = []): string {
  return `${textoCompra(o)} y llévate de regalo: ${textoRegalo(o, categorias)}`;
}

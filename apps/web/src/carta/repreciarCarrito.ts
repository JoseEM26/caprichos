import { calcularPrecioLinea } from '@caprichos/compartido';
import type { LineaCarrito, ProductoCarta } from './tipos';

export interface ResultadoReprecio {
  lineas: LineaCarrito[];
  repreciadas: string[];
  quitadas: string[];
}

/**
 * El carrito vive en sessionStorage: al volver a la carta sus precios pueden estar viejos. Pone a cada línea simple
 * (producto con tamaño y opciones) el precio vigente y quita las de productos o tamaños que ya no existen.
 * Combos, promos, regalos y paquetes no se tocan: su precio lo fija la oferta y el servidor lo revalida.
 */
export function repreciarLineas(lineas: LineaCarrito[], productos: ProductoCarta[]): ResultadoReprecio {
  const porId = new Map(productos.map((p) => [String(p.id), p]));
  const repreciadas: string[] = [];
  const quitadas: string[] = [];
  const salida: LineaCarrito[] = [];
  for (const lin of lineas) {
    if (lin.esRegalo || lin.ofertaId || lin.paqueteId || (lin.comboElecciones?.length ?? 0) > 0) {
      salida.push(lin);
      continue;
    }
    const prod = porId.get(String(lin.productoId));
    const tamano = lin.tamanoId ? prod?.tamanos?.find((t) => String(t.id) === String(lin.tamanoId)) : undefined;
    if (!prod || (lin.tamanoId && !tamano)) {
      quitadas.push(lin.nombre);
      continue;
    }
    const extras = new Map(prod.grupos.flatMap((g) => g.opciones.map((o) => [String(o.id), o.precioExtra] as const)));
    const opciones = lin.opciones.map((o) => (extras.has(String(o.id)) ? { ...o, precioExtra: extras.get(String(o.id)) as number } : o));
    const precioBase = tamano ? tamano.precio : prod.precio;
    const { precioUnitario, subtotal } = calcularPrecioLinea({ precioBase, opciones, cantidad: lin.cantidad });
    if (precioUnitario === lin.precioUnitario && precioBase === lin.precioBase) {
      salida.push(lin);
      continue;
    }
    repreciadas.push(lin.nombre);
    salida.push({ ...lin, precioBase, opciones, precioUnitario, subtotal });
  }
  return { lineas: salida, repreciadas, quitadas };
}

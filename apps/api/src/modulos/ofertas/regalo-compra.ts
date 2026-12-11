import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { categoriasAlcance, estaVigente } from './ofertas.util';

/**
 * Línea de la compra que cuenta para la condición (las cortesías ya vienen fuera).
 * `cantidad` son presentaciones (1 «Media docena», 6 «Unidad»). `ofertaId` es la promo que el cliente marca en la línea.
 */
export interface LineaCompraRegalo {
  productoId: string | number | bigint;
  categoriaId?: string | number | bigint | null;
  tamanoValorId?: string | number | bigint | null;
  ofertaId?: string | number | bigint | null;
  cantidad: number;
  subtotal: number;
}

export interface ContextoRegalo {
  lineas: LineaCompraRegalo[];
  subtotal: number;
  canal: string;
  modalidad?: string | null;
  ahora?: Date;
}

/** Campos de la oferta que la condición necesita (fila de Prisma). */
export interface OfertaCondicion {
  id?: bigint;
  lleva: number | null;
  compra_minima: unknown;
  alcance_producto_id: bigint | null;
  alcance_categoria_ids?: bigint[] | null;
  alcance_categoria_id?: bigint | null;
  alcance_tamano_valor_id?: bigint | null;
  independiente?: boolean;
}

/** ¿La línea es de lo que alcanza la promo (producto o categoría, y tamaño si lo exige)? Sin alcance, cualquier línea. */
function aplicaLinea(o: OfertaCondicion, l: LineaCompraRegalo): boolean {
  const producto = o.alcance_producto_id != null ? String(o.alcance_producto_id) : null;
  const categorias = categoriasAlcance(o).map(String);
  if (producto === null && categorias.length === 0) return true;
  const coincide = (producto !== null && String(l.productoId) === producto) || (l.categoriaId != null && categorias.includes(String(l.categoriaId)));
  const tamanoOk = o.alcance_tamano_valor_id == null || String(l.tamanoValorId ?? '') === String(o.alcance_tamano_valor_id);
  return coincide && tamanoOk;
}

/**
 * ¿La compra cumple la condición? Por cantidad: presentaciones de lo que alcanza la promo (con su tamaño si lo exige).
 * Por monto: subtotal mayor o igual a la compra mínima. Basta una.
 * Independiente: solo cuenta la línea marcada con su ofertaId (cantidad mínima y compra mínima si las tiene).
 */
export function cumpleCondicionRegalo(o: OfertaCondicion, ctx: Pick<ContextoRegalo, 'lineas' | 'subtotal'>): boolean {
  if (o.independiente) {
    const marcadas = ctx.lineas
      .filter((l) => l.ofertaId != null && o.id != null && String(l.ofertaId) === String(o.id) && aplicaLinea(o, l))
      .reduce((suma, l) => suma + l.cantidad, 0);
    if (marcadas === 0) return false;
    const okCantidad = o.lleva == null || marcadas >= o.lleva;
    const okMonto = o.compra_minima == null || ctx.subtotal >= Number(o.compra_minima);
    return okCantidad && okMonto;
  }
  const unidades = ctx.lineas.filter((l) => aplicaLinea(o, l)).reduce((suma, l) => suma + l.cantidad, 0);
  const porCantidad = o.lleva != null && unidades >= o.lleva;
  // Con un producto y una cantidad exigidos («2 carrot cake»), la compra mínima no abre el regalo: cualquier pedido de ese monto lo llevaría
  const porMonto = o.compra_minima != null && ctx.subtotal >= Number(o.compra_minima) && !(o.alcance_producto_id != null && o.lleva != null && o.lleva > 0);
  return porCantidad || porMonto;
}

/** Fila de oferta REGALO que el cliente marca en una línea (la carta manda su ofertaId). Otro tipo: null. */
export async function ofertaRegaloMarcada(prisma: PrismaService, ofertaId: string | number | bigint) {
  const oferta = await prisma.oferta.findUnique({ where: { id: BigInt(ofertaId) } });
  return oferta?.tipo === 'REGALO' ? oferta : null;
}

/**
 * Valida la línea de producto que marca una promo REGALO: vigente (horario, canal, modalidad, usos), el producto
 * y tamaño que exige y la cantidad de presentaciones (lleva). Lanza un error claro en español si no cumple.
 */
export function validarLineaMarcadaRegalo(
  o: OfertaCondicion & { nombre: string; tipo: string },
  vigencia: { canal: string; modalidad?: string | null; ahora?: Date } & Record<string, unknown>,
  l: LineaCompraRegalo,
): void {
  if (!estaVigente(o as any, vigencia.canal, vigencia.ahora ?? new Date(), vigencia.modalidad)) {
    throw new BadRequestException({ codigo: 'PROMO_NO_VIGENTE', mensaje: `La promoción «${o.nombre}» no está vigente para este pedido (horario, canal, modalidad o usos)` });
  }
  if (!aplicaLinea(o, l)) {
    throw new BadRequestException({ codigo: 'PROMO_NO_APLICA', mensaje: `La promoción «${o.nombre}» no aplica a este producto o tamaño` });
  }
  if (o.lleva != null && l.cantidad < o.lleva) {
    throw new BadRequestException({
      codigo: 'PROMO_CANTIDAD_INSUFICIENTE',
      mensaje: `La promoción «${o.nombre}» necesita ${o.lleva} de este producto y tamaño (llevas ${l.cantidad})`,
    });
  }
}

/** Promos REGALO vigentes ahora para el canal y la modalidad, con si la compra ya cumple su condición. */
export async function regalosDisponibles(prisma: PrismaService, ctx: ContextoRegalo) {
  const candidatas = await prisma.oferta.findMany({
    where: { tipo: 'REGALO', activo: true },
    orderBy: [{ orden: 'asc' }, { id: 'asc' }],
  });
  return candidatas
    .filter((oferta) => oferta.tipo === 'REGALO' && ((oferta.regalo_producto_ids ?? []).length > 0 || (oferta.regalo_categoria_ids ?? []).length > 0))
    .filter((oferta) => estaVigente(oferta, ctx.canal, ctx.ahora ?? new Date(), ctx.modalidad))
    .map((oferta) => ({ oferta, cumple: cumpleCondicionRegalo(oferta, ctx) }));
}

/**
 * Productos entre los que el cliente elige un regalo: los explícitos (en su orden) y los activos (no ocultos)
 * de sus categorías, sin repetir. Los de categoría van por nombre.
 */
export async function productosDeRegalo(prisma: PrismaService, oferta: { regalo_producto_ids: bigint[]; regalo_categoria_ids?: bigint[] | null }): Promise<bigint[]> {
  const categorias = oferta.regalo_categoria_ids ?? [];
  const deCategorias = categorias.length
    ? await prisma.producto.findMany({
        where: { categoria_id: { in: categorias }, oculto: false },
        select: { id: true },
        orderBy: [{ nombre: 'asc' }],
      })
    : [];
  const ids = new Set([...oferta.regalo_producto_ids.map(String), ...deCategorias.map((p) => String(p.id))]);
  return [...ids].map((id) => BigInt(id));
}

/**
 * Producto que se regala: el elegido por el cliente si está en la unión de la oferta; si no, el primero.
 * Sin productos devuelve null.
 */
export function productoRegaloElegido(productoIds: bigint[], elegido?: string | null): bigint | null {
  if (productoIds.length === 0) return null;
  const valido = elegido ? productoIds.find((id) => String(id) === String(elegido)) : undefined;
  return valido ?? productoIds[0];
}

/** Ofertas (combo o regalo) con envío gratis que cumplen horario, días, canal y modalidad. Solo delivery. */
async function envioGratisDeOfertas(
  prisma: PrismaService,
  where: Record<string, unknown>,
  ctx: { canal: string; modalidad?: string | null; ahora?: Date },
): Promise<boolean> {
  if (ctx.modalidad !== 'DELIVERY') return false;
  const ofertas = await prisma.oferta.findMany({
    where: { ...where, tipo: { in: ['COMBO', 'REGALO'] }, incluye_envio_gratis: true } as any,
  });
  // Sin límite de usos: el uso ya se contó al crear el pedido; aquí solo importan horario, días y canal
  return ofertas.some(
    (o) =>
      (o.tipo === 'COMBO' || o.tipo === 'REGALO') &&
      o.incluye_envio_gratis === true &&
      estaVigente({ ...o, limite_usos: null }, ctx.canal, ctx.ahora ?? new Date(), ctx.modalidad),
  );
}

/**
 * ¿Alguna de estas ofertas (combos o regalos cumplidos del pedido) deja el envío en S/ 0? Solo con delivery.
 * Los regalos llegan aquí solo si ya cumplen la condición (lo decide quien arma el pedido).
 */
export async function incluyeEnvioGratisPorOferta(
  prisma: PrismaService,
  ctx: ContextoRegalo & { ofertaIdsEnPedido?: (string | number | bigint)[] },
): Promise<boolean> {
  const ids = (ctx.ofertaIdsEnPedido ?? []).map((id) => BigInt(id));
  if (ids.length === 0) return false;
  return envioGratisDeOfertas(prisma, { id: { in: ids } }, ctx);
}

/** Igual que incluyeEnvioGratisPorOferta, con las ofertas de las líneas de un pedido ya creado (ubicar, cambiar, editar). */
export async function envioGratisPorOfertasDelPedido(
  prisma: PrismaService,
  pedido: { id: bigint; canal: string; modalidad: string; creado_en: Date },
  regalosExcluidos: bigint[] = [],
): Promise<boolean> {
  // Combo: sus líneas. Regalo: solo si el pedido tiene la línea de regalo (una marca sola no da el envío)
  return envioGratisDeOfertas(prisma, { OR: [
    { tipo: 'COMBO', pedidoLineas: { some: { pedido_id: pedido.id } } },
    { tipo: 'REGALO', pedidoLineas: { some: { pedido_id: pedido.id, es_regalo: true, id: { notIn: regalosExcluidos } } } },
  ] }, {
    canal: pedido.canal,
    modalidad: pedido.modalidad,
    ahora: pedido.creado_en,
  });
}

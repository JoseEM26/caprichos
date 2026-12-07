import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../comun/prisma/prisma.service';

/** Mínimo de veces que un producto debe haberse pedido para sugerirlo como compra recurrente. */
export const MIN_VECES_RECURRENTE = 2;

export interface CompraRecurrente {
  productoId: string;
  nombre: string;
  veces: number;
}

/**
 * Compras recurrentes de un cliente con cuenta: los productos que más ha pedido (líneas de cuenta, sin cortesías,
 * regalos, cargos libres ni partes de un combo, y sin pedidos anulados, rechazados o del personal). Solo sugiere productos no ocultos.
 */
@Injectable()
export class ComprasRecurrentesService {
  constructor(private readonly prisma: PrismaService) {}

  async deCliente(partyId: bigint, max = 3): Promise<CompraRecurrente[]> {
    const grupos = await this.prisma.pedidoLinea.groupBy({
      by: ['producto_id'],
      where: {
        producto_id: { not: null },
        es_cortesia: false,
        es_regalo: false,
        cargo_libre: false,
        linea_combo_id: null,
        pedido: { party_id: partyId, es_personal: false, estado: { notIn: ['ANULADO', 'RECHAZADO'] } },
      },
      _count: { _all: true },
      having: { producto_id: { _count: { gte: MIN_VECES_RECURRENTE } } },
      orderBy: { _count: { producto_id: 'desc' } },
      take: max * 3,
    });
    if (!grupos.length) return [];
    const productos = await this.prisma.producto.findMany({
      where: { id: { in: grupos.map((g) => g.producto_id!) }, oculto: false },
      select: { id: true, nombre: true },
    });
    const nombre = new Map(productos.map((p) => [p.id.toString(), p.nombre]));
    return grupos
      .filter((g) => nombre.has(g.producto_id!.toString()))
      .slice(0, max)
      .map((g) => ({ productoId: g.producto_id!.toString(), nombre: nombre.get(g.producto_id!.toString())!, veces: g._count._all }));
  }
}

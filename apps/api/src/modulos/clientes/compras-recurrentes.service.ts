import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { CANALES_CLIENTE_EN_PARTY } from './cliente-del-pedido';

/** Mínimo de veces que un producto debe haberse pedido para sugerirlo como compra recurrente. */
export const MIN_VECES_RECURRENTE = 2;

export interface CompraRecurrente {
  productoId: string;
  nombre: string;
  veces: number;
}

export interface PedidoReciente {
  id: string;
  fecha: string;
  total: number;
  /** Hasta 3 productos, p. ej. «2 × Frappe Mocha, Cheesecake» */
  resumen: string;
}

export interface PreferenciasCliente {
  masPedidos: CompraRecurrente[];
  ultimosPedidos: PedidoReciente[];
  ultimaCompra: string | null;
}

/** Pedidos de ese cliente: ligados por cliente_party_id, o (carta/WhatsApp/bot) por el party del propio pedido. */
function pedidosDe(partyId: bigint) {
  return {
    es_personal: false,
    estado: { notIn: ['ANULADO', 'RECHAZADO'] },
    OR: [{ cliente_party_id: partyId }, { cliente_party_id: null, party_id: partyId, canal: { in: CANALES_CLIENTE_EN_PARTY } }],
  };
}

/**
 * Compras recurrentes de un cliente con cuenta: los productos que más ha pedido (líneas de cuenta, sin cortesías,
 * regalos, cargos libres ni partes de un combo, y sin pedidos anulados, rechazados o del personal). Solo sugiere productos no ocultos.
 */
@Injectable()
export class ComprasRecurrentesService {
  constructor(private readonly prisma: PrismaService) {}

  async deCliente(partyId: bigint, max = 3, opciones: { desde?: Date; minVeces?: number } = {}): Promise<CompraRecurrente[]> {
    const minVeces = opciones.minVeces ?? MIN_VECES_RECURRENTE;
    const grupos = await this.prisma.pedidoLinea.groupBy({
      by: ['producto_id'],
      where: {
        producto_id: { not: null },
        es_cortesia: false,
        es_regalo: false,
        cargo_libre: false,
        linea_combo_id: null,
        pedido: { ...pedidosDe(partyId), ...(opciones.desde ? { creado_en: { gte: opciones.desde } } : {}) },
      },
      _count: { _all: true },
      having: { producto_id: { _count: { gte: minVeces } } },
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

  /** Panel «Preferencias» de Caja/Mozo: más pedidos (90 días, hasta 5), últimos 3 pedidos y última compra. Sin datos personales. */
  async preferenciasDe(partyId: bigint): Promise<PreferenciasCliente> {
    const desde = new Date(Date.now() - 90 * 24 * 3600 * 1000);
    const [masPedidos, pedidos] = await Promise.all([
      this.deCliente(partyId, 5, { desde, minVeces: 1 }),
      this.prisma.pedido.findMany({
        where: pedidosDe(partyId),
        orderBy: { creado_en: 'desc' },
        take: 3,
        select: {
          id: true,
          creado_en: true,
          total: true,
          lineas: { where: { linea_combo_id: null, cargo_libre: false }, orderBy: { id: 'asc' }, take: 3, select: { nombre: true, cantidad: true } },
        },
      }),
    ]);
    const ultimosPedidos = pedidos.map((p) => ({
      id: p.id.toString(),
      fecha: p.creado_en.toISOString(),
      total: Number(p.total),
      resumen: p.lineas.map((l) => (l.cantidad > 1 ? `${l.cantidad} × ${l.nombre}` : l.nombre)).join(', '),
    }));
    return { masPedidos, ultimosPedidos, ultimaCompra: ultimosPedidos[0]?.fecha ?? null };
  }
}

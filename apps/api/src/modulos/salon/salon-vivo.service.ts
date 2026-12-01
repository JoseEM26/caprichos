import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { obtenerRangoHoyLima } from '../plano/plano.util';
import { celularValido } from '../clientes/party-puntos.service';
import { jornadaDe } from '../asistencia/asistencia.calculo';
import { SalonVivoCamaraService } from './salon-vivo-camara.service';
import { armarSalonVivo, AvatarVivo, SalonVivo } from './salon-vivo.util';

const nombrePila = (n: string | null | undefined): string | null => (n ?? '').trim().split(/\s+/)[0] || null;

/** Rol real del sistema a los 4 que dibuja la escena (el resto no sale). */
const ROL_ESCENA: Record<string, 'MOZO' | 'COCINERO' | 'REPARTIDOR' | 'CAJERO'> = {
  MOZO: 'MOZO', COCINA: 'COCINERO', REPARTIDOR: 'REPARTIDOR', APOYO_DELIVERY: 'REPARTIDOR', CAJERO: 'CAJERO',
};

/** Salón en vivo (solo lectura): plano real + estado de mesas, cocina, despacho y reparto del día de Lima. */
@Injectable()
export class SalonVivoService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly camara?: SalonVivoCamaraService) {}

  async obtener(ahora: Date = new Date()): Promise<SalonVivo> {
    const { inicio, fin } = obtenerRangoHoyLima(ahora);

    const [pisos, pedidos, reservas, caja, espera, marcas] = await Promise.all([
      this.prisma.piso.findMany({
        where: { activo: true },
        orderBy: { id: 'asc' },
        include: { elementos: { orderBy: [{ numero: 'asc' }, { id: 'asc' }] } },
      }),
      this.prisma.pedido.findMany({
        where: { creado_en: { gte: inicio, lte: fin }, es_personal: false },
        select: {
          id: true, codigo: true, modalidad: true, estado: true, cliente_nombre: true, pago_estado: true,
          creado_en: true, pasa_cocina_en: true, listo_en: true, entregado_mesa_en: true, entregado_en: true,
          cobro_mozo_en: true, despachado_en: true, espera_personas: true, party_id: true, cliente_telefono: true,
          mesas: { select: { mesa_id: true, mesa_nombre: true, abierta: true } },
          comandas: { select: { estado: true, area: { select: { nombre: true } } } },
          repartidor_party_id: true, eta_min: true, eta_max: true,
          lineas: {
            select: {
              nombre: true, cantidad: true, tamano: true, opciones: true, nombres_persona: true, listas: true, despachadas: true,
              area: { select: { nombre: true } },
              producto: { select: { categoria: { select: { nombre: true } } } },
            },
          },
        },
      }),
      this.prisma.reserva.findMany({
        where: { estado: 'ACTIVA', hora: { gte: inicio, lte: fin } },
        orderBy: { hora: 'asc' },
        select: { id: true, nombre: true, personas: true, hora: true, pedido_id: true, mesas: { select: { mesa_id: true, mesa: { select: { nombre: true, numero: true } } } } },
      }),
      this.prisma.caja.findFirst({ where: { estado: 'ABIERTA' }, select: { id: true } }),
      // Lista de espera de mesa: pedidos de mesa sin mesa todavía, de hoy y vivos (misma regla que /admin/salon/espera)
      this.prisma.pedido.findMany({
        where: { modalidad: 'MESA', espera_mesa_desde: { gte: inicio }, estado: { notIn: ['ANULADO', 'ENTREGADO'] } },
        orderBy: [{ espera_mesa_desde: 'asc' }, { id: 'asc' }],
        select: { cliente_nombre: true, espera_personas: true, espera_mesa_desde: true },
      }),
      // Marcas de asistencia de la jornada (sin anuladas): la última de cada persona dice si sigue en el local
      this.prisma.asistenciaMarca.findMany({
        where: { jornada: new Date(`${jornadaDe(ahora).jornada}T00:00:00Z`), estado: { not: 'ANULADA' } },
        orderBy: { momento: 'asc' },
        select: { party_id: true, tipo: true },
      }),
    ]);

    // Pedido sin party: se une por el celular del pedido con la cuenta de cliente de ese celular (solo para sacar su avatar)
    const celulares = [...new Set(pedidos.filter((p) => p.party_id == null).map((p) => celularValido(p.cliente_telefono)).filter((x): x is string => !!x))];
    const partyPorCelular = new Map<string, bigint>();
    if (celulares.length) {
      const cuentas = await this.prisma.customerAccount.findMany({ where: { telefono: { in: celulares }, activo: true }, select: { telefono: true, party_id: true } });
      for (const c of cuentas) if (c.telefono) partyPorCelular.set(c.telefono, c.party_id);
    }
    const partyDe = (p: { party_id: bigint | null; cliente_telefono: string | null }): bigint | null =>
      p.party_id ?? partyPorCelular.get(celularValido(p.cliente_telefono) ?? '') ?? null;

    // Avatares de los clientes de todos los pedidos en UNA consulta (sin N+1); solo retrato y configuración
    // Presentes: la última marca de la jornada es ENTRADA o vuelta de almuerzo (SALIDA_ALMUERZO y SALIDA = no está)
    const ultima = new Map<string, string>();
    for (const m of marcas) ultima.set(String(m.party_id), m.tipo);
    const presentesIds = [...ultima].filter(([, t]) => t === 'ENTRADA' || t === 'ENTRADA_ALMUERZO').map(([id]) => BigInt(id));
    const cuentas = presentesIds.length
      ? await this.prisma.userAccount.findMany({
          where: { party_id: { in: presentesIds }, activo: true },
          select: {
            party_id: true, rol: true,
            rolesExtra: { where: { OR: [{ vence_en: null }, { vence_en: { gt: ahora } }] }, select: { rol: true } },
            areasCocina: { select: { area: { select: { nombre: true } } } },
          },
        })
      : [];

    // Avatares, nombres de repartidores y del personal presente en UNA consulta (sin N+1); del avatar solo retrato y configuración
    const partyIds = [...new Set([
      ...pedidos.map(partyDe).filter((x): x is bigint => x != null),
      ...pedidos.map((p) => p.repartidor_party_id).filter((x): x is bigint => x != null),
      ...presentesIds,
    ])];
    const avatares = new Map<string, AvatarVivo>();
    const nombres = new Map<string, string | null>();
    if (partyIds.length) {
      const personas = await this.prisma.person.findMany({
        where: { party_id: { in: partyIds } },
        select: { party_id: true, nombres: true, avatar_url: true, avatar_config: true },
      });
      for (const pe of personas) {
        nombres.set(String(pe.party_id), nombrePila(pe.nombres));
        if (pe.avatar_url || pe.avatar_config) avatares.set(String(pe.party_id), { url: pe.avatar_url ?? null, config: (pe.avatar_config as object | null) ?? null });
      }
    }

    const personal: NonNullable<SalonVivo['personal']> = [];
    for (const c of cuentas) {
      const nombre = nombres.get(String(c.party_id));
      if (!nombre) continue;
      // Un rol por persona: el principal si calza; si no, el primer rol extra que calce
      const rolReal = [c.rol, ...c.rolesExtra.map((r) => r.rol)].find((r) => ROL_ESCENA[r]);
      if (!rolReal) continue;
      const rol = ROL_ESCENA[rolReal];
      personal.push({ nombre, rol, area: rol === 'COCINERO' ? c.areasCocina[0]?.area.nombre ?? null : null });
    }

    const vivo = armarSalonVivo({
      ahora,
      avatares,
      personal,
      espera: espera.map((e) => ({
        personas: e.espera_personas ?? 1,
        minutos: Math.max(0, Math.floor((ahora.getTime() - e.espera_mesa_desde!.getTime()) / 60000)),
        nombre: nombrePila(e.cliente_nombre),
      })),
      cajaAbierta: !!caja,
      pisos: pisos.map((p) => ({
        id: String(p.id),
        nombre: p.nombre,
        cuadriculaAncho: p.cuadricula_ancho,
        cuadriculaAlto: p.cuadricula_alto,
        elementos: p.elementos.map((e) => ({
          id: String(e.id), tipo: e.tipo, nombre: e.nombre, x: e.x, y: e.y, ancho: e.ancho, alto: e.alto,
          numero: e.numero, asientos: e.asientos, activo: e.activo,
        })),
      })),
      pedidos: pedidos.map((p) => ({
        ...p,
        party_id: partyDe(p),
        repartidor: p.repartidor_party_id != null ? nombres.get(String(p.repartidor_party_id)) ?? null : null,
        mesas: p.mesas.map((m) => ({ mesaId: m.mesa_id, nombre: m.mesa_nombre, abierta: m.abierta })),
      })),
      reservas: reservas.map((r) => ({
        id: r.id, nombre: r.nombre, personas: r.personas, hora: r.hora, pedido_id: r.pedido_id,
        mesas: r.mesas.map((m) => ({ mesaId: m.mesa_id, nombre: m.mesa?.nombre ?? (m.mesa?.numero ? `Mesa ${m.mesa.numero}` : null) })),
      })),
    });
    return { ...vivo, camaraRemota: (await this.camara?.leer()) ?? null };
  }
}

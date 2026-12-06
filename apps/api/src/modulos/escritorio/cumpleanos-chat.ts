import { PrismaService } from '../../comun/prisma/prisma.service';

export interface ClienteChat {
  partyId: bigint;
  telefono: string | null;
}

export interface ChatDeCliente {
  conversacionId: string | null;
  /** Hay un mensaje ENTRANTE de ese chat en las últimas 24 h (ventana de WhatsApp abierta). */
  ventanaAbierta: boolean;
}

/**
 * Une cada cliente con su chat de WhatsApp: por conversacion.party_id (sirve con número oculto, identificador USUARIO_WA)
 * o por teléfono (51 + celular). Si hay varios, prefiere el que tiene la ventana abierta.
 */
export async function chatsDeClientes(prisma: PrismaService, clientes: ClienteChat[], ahora: Date): Promise<Map<string, ChatDeCliente>> {
  const mapa = new Map<string, ChatDeCliente>();
  if (!clientes.length) return mapa;
  const telefonos = clientes.filter((c) => c.telefono).map((c) => `51${c.telefono}`);
  const convs = await prisma.conversacion.findMany({
    where: { OR: [{ party_id: { in: clientes.map((c) => c.partyId) } }, ...(telefonos.length ? [{ telefono: { in: telefonos } }] : [])] },
    select: { id: true, telefono: true, party_id: true },
  });
  const abiertas = convs.length
    ? await prisma.whatsappMensaje.findMany({
        where: { conversacion_id: { in: convs.map((c) => c.id) }, direccion: 'ENTRANTE', creado_en: { gte: new Date(ahora.getTime() - 24 * 3600000) } },
        select: { conversacion_id: true },
        distinct: ['conversacion_id'],
      })
    : [];
  const conVentana = new Set(abiertas.map((m) => String(m.conversacion_id)));
  for (const c of clientes) {
    const candidatas = convs.filter((v) => v.party_id === c.partyId || (!!c.telefono && v.telefono === `51${c.telefono}`));
    if (!candidatas.length) {
      mapa.set(String(c.partyId), { conversacionId: null, ventanaAbierta: false });
      continue;
    }
    const elegida = candidatas.find((v) => conVentana.has(String(v.id))) ?? candidatas[0];
    mapa.set(String(c.partyId), {
      conversacionId: String(elegida.id),
      ventanaAbierta: candidatas.some((v) => conVentana.has(String(v.id))),
    });
  }
  return mapa;
}

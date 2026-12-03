import type { PrismaService } from '../../comun/prisma/prisma.service';
import { partyClienteDelPedido } from '../clientes/cliente-del-pedido';
import { estadoVerificacionCliente } from '../clientes/estado-verificacion-cliente';

export interface FidelidadTicket {
  telefono: string | null;
  puntos: number | null;
  ganados: number | null;
  registrado: boolean;
  mensaje: string;
}

const soles = (n: number) => `S/ ${n.toFixed(2)}`;

/** Mensaje del ticket (1 punto = S/ 1 de descuento). Se redacta aquí: cambiarlo no exige un programa de impresión nuevo. */
export function mensajeFidelidad(puntos: number | null, registrado: boolean): string {
  const p = puntos ?? 0;
  if (!registrado) {
    return p > 0
      ? `Crea tu contraseña en caprichos.pe y usa tus ${p.toFixed(2)} puntos en tu próximo pedido.`
      : 'Regístrate en caprichos.pe con tu celular para sumar y usar tus puntos.';
  }
  if (p <= 0) return 'Cada compra suma puntos: acumula y canjéalos en tu próximo pedido.';
  if (p < 10) return `¡Estás muy cerca! Te faltan ${(10 - p).toFixed(2)} puntos para juntar ${soles(10)} de descuento.`;
  return `¡Tienes ${soles(p)} en puntos! Úsalos en tu próximo pedido.`;
}

/** Puntos y estado de registro del cliente del pedido; null si el pedido no tiene cliente con cuenta. Nunca lanza. */
export async function fidelidadParaTicket(prisma: PrismaService, pedido: any, telefonoEnmascarado: string | null): Promise<FidelidadTicket | null> {
  try {
    const partyId = partyClienteDelPedido(pedido);
    if (!partyId) return null;
    const party = await prisma.party.findUnique({
      where: { id: partyId },
      select: {
        estado: true,
        cuentaCliente: { select: { hash: true, activo: true, clave_cambiada_en: true } },
        consentimientos: { where: { canal: { in: ['CARTA', 'CAJA'] } }, select: { canal: true, aceptado_en: true } },
        roles: { where: { rol: 'CLIENTE' }, select: { hasta: true, customer_detail: { select: { puntos: true } } }, take: 1 },
      },
    });
    if (!party) return null;
    const rol = party.roles[0];
    const puntos = rol?.customer_detail ? Math.round(Number(rol.customer_detail.puntos) * 100) / 100 : null;
    const cuenta = party.cuentaCliente;
    const verif = estadoVerificacionCliente({
      tieneContrasena: Boolean(cuenta?.hash),
      cuentaActiva: Boolean(cuenta?.activo) && rol?.hasta == null && party.estado === 'ACTIVO',
      saldo: puntos ?? 0,
      consentimientosCarta: party.consentimientos.filter((c) => c.canal === 'CARTA').map((c) => c.aceptado_en),
      creadoEnMostrador: party.consentimientos.some((c) => c.canal === 'CAJA'),
      claveCambiadaEn: cuenta?.clave_cambiada_en ?? null,
    });
    const ganados = Number(pedido.puntos_ganados ?? 0);
    return {
      telefono: telefonoEnmascarado,
      puntos,
      ganados: ganados > 0 ? ganados : null,
      registrado: verif.verificado,
      mensaje: mensajeFidelidad(puntos, verif.verificado),
    };
  } catch {
    return null;
  }
}

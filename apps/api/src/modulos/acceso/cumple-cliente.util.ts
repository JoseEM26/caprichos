import { PrismaService } from '../../comun/prisma/prisma.service';
import { diaCalendarioLima, diasParaCumpleanos } from '../../comun/fechas-lima';
import { UsuarioAutenticado } from './acceso.tipos';
import { permisosDeCuenta, permisosDeRoles, rolesDelUsuario } from './roles-usuario';

/** Partys (en texto) que cumplen hoy o en los próximos 7 días, con los días que faltan (0 = hoy). Nunca sale día ni mes. */
async function partysConCumpleCercano(prisma: PrismaService, partyIds: (bigint | null | undefined)[]): Promise<Map<string, number>> {
  const ids = [...new Set(partyIds.filter((x): x is bigint => x != null))];
  const salida = new Map<string, number>();
  if (!ids.length) return salida;
  const personas = await prisma.person.findMany({
    where: { party_id: { in: ids } },
    select: { party_id: true, cumple_dia: true, cumple_mes: true },
  });
  const hoy = diaCalendarioLima();
  for (const p of personas) {
    const dias = diasParaCumpleanos(p.cumple_dia, p.cumple_mes, hoy);
    if (dias !== null) salida.set(p.party_id.toString(), dias);
  }
  return salida;
}

/** Días que faltan (0 = hoy, máx. 7) para el cumpleaños de una persona ya cargada. Sin dato o más lejos: null. */
export function diasParaCumple(p: { cumple_dia?: number | null; cumple_mes?: number | null } | null | undefined): number | null {
  return p ? diasParaCumpleanos(p.cumple_dia, p.cumple_mes, diaCalendarioLima()) : null;
}

/** Cumpleaños de una persona (ya cargada) es hoy en Lima. Sin dato: false. */
export function esCumpleHoy(p: { cumple_dia?: number | null; cumple_mes?: number | null } | null | undefined): boolean {
  return diasParaCumple(p) === 0;
}

/** Quien da cortesías (permiso cortesias/dar, por rol o extra vigente) ve la marca «Cumple hoy». */
export async function puedeVerCumpleClientes(prisma: PrismaService, usuario?: UsuarioAutenticado): Promise<boolean> {
  if (!usuario?.partyId) return false;
  const roles = rolesDelUsuario(usuario);
  const cuenta = await prisma.userAccount.findUnique({ where: { party_id: usuario.partyId }, select: { id: true } });
  const permisos = cuenta ? await permisosDeCuenta(prisma, cuenta.id, roles) : await permisosDeRoles(prisma, roles);
  return permisos.includes('cortesias/dar');
}

/**
 * Partys con la marca de cumpleaños (hoy = 0, o 1 a 7 días) para quien consulta. Vacío si nadie cumple cerca
 * o si quien consulta no da cortesías (en ese caso ni se consulta el permiso). Una consulta de personas por llamada.
 */
export async function clientesConCumpleCercanoVisibles(
  prisma: PrismaService,
  usuario: UsuarioAutenticado | undefined,
  partyIds: (bigint | null | undefined)[],
): Promise<Map<string, number>> {
  const cercanos = await partysConCumpleCercano(prisma, partyIds);
  if (!cercanos.size) return cercanos;
  return (await puedeVerCumpleClientes(prisma, usuario)) ? cercanos : new Map();
}

/** Solo quienes cumplen hoy. */
export async function clientesQueCumplenHoyVisibles(
  prisma: PrismaService,
  usuario: UsuarioAutenticado | undefined,
  partyIds: (bigint | null | undefined)[],
): Promise<Set<string>> {
  const m = await clientesConCumpleCercanoVisibles(prisma, usuario, partyIds);
  return new Set([...m].filter(([, d]) => d === 0).map(([id]) => id));
}

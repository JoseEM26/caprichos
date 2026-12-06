import { PrismaService } from '../../comun/prisma/prisma.service';
import { diaCalendarioLima, esCumpleanosHoy } from '../../comun/fechas-lima';
import { UsuarioAutenticado } from './acceso.tipos';
import { permisosDeCuenta, permisosDeRoles, rolesDelUsuario } from './roles-usuario';

/** Partys (en texto) que cumplen años hoy (día de Lima). Solo ids: nunca día ni mes salen de aquí. */
async function partysQueCumplenHoy(prisma: PrismaService, partyIds: (bigint | null | undefined)[]): Promise<Set<string>> {
  const ids = [...new Set(partyIds.filter((x): x is bigint => x != null))];
  if (!ids.length) return new Set();
  const personas = await prisma.person.findMany({
    where: { party_id: { in: ids } },
    select: { party_id: true, cumple_dia: true, cumple_mes: true },
  });
  const hoy = diaCalendarioLima();
  return new Set(personas.filter((p) => esCumpleanosHoy(p.cumple_dia, p.cumple_mes, hoy)).map((p) => p.party_id.toString()));
}

/** Cumpleaños de una persona (ya cargada) es hoy en Lima. Sin dato: false. */
export function esCumpleHoy(p: { cumple_dia?: number | null; cumple_mes?: number | null } | null | undefined): boolean {
  return !!p && esCumpleanosHoy(p.cumple_dia, p.cumple_mes, diaCalendarioLima());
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
 * Partys con la marca «Cumple hoy» para quien consulta. Vacío si nadie de esos partys cumple hoy
 * o si quien consulta no da cortesías (en ese caso ni se consulta el permiso). Una consulta de personas por llamada.
 */
export async function clientesQueCumplenHoyVisibles(
  prisma: PrismaService,
  usuario: UsuarioAutenticado | undefined,
  partyIds: (bigint | null | undefined)[],
): Promise<Set<string>> {
  const cumplen = await partysQueCumplenHoy(prisma, partyIds);
  if (!cumplen.size) return cumplen;
  return (await puedeVerCumpleClientes(prisma, usuario)) ? cumplen : new Set();
}

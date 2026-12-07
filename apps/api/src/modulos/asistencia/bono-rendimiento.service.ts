import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { SIN_ABANDONADOS_EN_LINEA } from '../../comun/pago-online-pendiente';
import { finDiaLimaIso, hoyLimaIso, inicioDiaLimaIso } from '../../comun/fechas-lima';
import { UsuarioAutenticado } from '../acceso/acceso.tipos';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { EscalaBono, escalaDelDia, estadoDelDia, validarNiveles } from './bono-rendimiento.calculo';

const fechaDb = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoDe = (d: Date) => d.toISOString().slice(0, 10);

const aEscala = (e: any): EscalaBono => ({
  id: Number(e.id),
  nombre: e.nombre,
  diasSemana: [...e.dias_semana].sort(),
  fechas: e.fechas.map(isoDe).sort(),
  activo: e.activo,
  niveles: [...e.niveles]
    .sort((a: any, b: any) => a.orden - b.orden)
    .map((n: any) => ({ orden: n.orden, nombre: n.nombre, ventaMinima: Number(n.venta_minima), bono: Number(n.bono) })),
});

/**
 * Bono por rendimiento diario: escalas de venta con 3 niveles editables por día de la semana y fecha especial.
 * La venta del día es la del Escritorio y Reportes: total del pedido (con envío, sin propina), sin ANULADO ni RECHAZADO
 * ni pedidos del personal. Esta base NO paga nada: solo dice en qué nivel va el día.
 */
@Injectable()
export class BonoRendimientoService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly auditoria?: AuditoriaService) {}

  async listar(): Promise<EscalaBono[]> {
    const filas = await this.prisma.bonoEscala.findMany({ include: { niveles: true }, orderBy: { id: 'asc' } });
    return filas.map(aEscala);
  }

  /** Venta del día de Lima (soles, 2 decimales). */
  async ventaDelDia(fecha: string): Promise<number> {
    const r = await this.prisma.pedido.aggregate({
      _sum: { total: true },
      where: {
        estado: { notIn: ['ANULADO', 'RECHAZADO'] },
        es_personal: false,
        ...SIN_ABANDONADOS_EN_LINEA,
        creado_en: { gte: inicioDiaLimaIso(fecha), lte: finDiaLimaIso(fecha) },
      },
    });
    return Math.round(Number(r._sum.total ?? 0) * 100) / 100;
  }

  /** Escala, venta, nivel alcanzado y lo que falta para el siguiente, de un día (hoy por defecto). */
  async estado(fecha: string = hoyLimaIso()) {
    const escala = escalaDelDia(fecha, await this.listar());
    // sin escala ese día no hace falta leer las ventas
    const venta = escala ? await this.ventaDelDia(fecha) : 0;
    return { fecha, ...estadoDelDia(venta, escala) };
  }

  async crear(dto: { nombre: string; diasSemana: number[]; fechas: string[]; activo?: boolean; niveles: Array<{ nombre: string; ventaMinima: number; bono: number }> }, usuario: UsuarioAutenticado, ip?: string) {
    await this.validar(dto);
    const e = await this.prisma.bonoEscala.create({
      data: { ...this.datos(dto, usuario), niveles: { create: this.niveles(dto.niveles) } },
      include: { niveles: true },
    });
    await this.auditar('CREAR_ESCALA_BONO', usuario, ip, e.id, { despues: aEscala(e) });
    return aEscala(e);
  }

  async editar(id: number, dto: { nombre: string; diasSemana: number[]; fechas: string[]; activo?: boolean; niveles: Array<{ nombre: string; ventaMinima: number; bono: number }> }, usuario: UsuarioAutenticado, ip?: string) {
    const antes = await this.prisma.bonoEscala.findUnique({ where: { id: BigInt(id) }, include: { niveles: true } });
    if (!antes) throw new NotFoundException({ codigo: 'ESCALA_NO_ENCONTRADA', mensaje: 'Escala no encontrada' });
    await this.validar(dto, antes.id);
    const e = await this.prisma.$transaction(async (tx) => {
      await tx.bonoNivel.deleteMany({ where: { escala_id: antes.id } });
      return tx.bonoEscala.update({
        where: { id: antes.id },
        data: { ...this.datos(dto, usuario), actualizado_en: new Date(), niveles: { create: this.niveles(dto.niveles) } },
        include: { niveles: true },
      });
    });
    await this.auditar('EDITAR_ESCALA_BONO', usuario, ip, e.id, { antes: aEscala(antes), despues: aEscala(e) });
    return aEscala(e);
  }

  private datos(dto: { nombre: string; diasSemana: number[]; fechas: string[]; activo?: boolean }, usuario: UsuarioAutenticado) {
    return {
      nombre: dto.nombre.trim(),
      dias_semana: [...new Set(dto.diasSemana)].sort(),
      fechas: [...new Set(dto.fechas)].sort().map(fechaDb),
      activo: dto.activo ?? true,
      actualizado_por: usuario.partyId,
    };
  }

  private niveles(niveles: Array<{ nombre: string; ventaMinima: number; bono: number }>) {
    return niveles.map((n, i) => ({ orden: i + 1, nombre: n.nombre.trim(), venta_minima: n.ventaMinima, bono: n.bono }));
  }

  /** Niveles válidos y ningún día de la semana ni fecha repetidos en otra escala activa (el día tendría dos escalas). */
  private async validar(dto: { diasSemana: number[]; fechas: string[]; activo?: boolean; niveles: Array<{ nombre: string; ventaMinima: number; bono: number }> }, excepto?: bigint) {
    const error = validarNiveles(dto.niveles);
    if (error) throw new BadRequestException({ codigo: 'NIVELES_INVALIDOS', mensaje: error });
    if (dto.fechas.some((f) => Number.isNaN(Date.parse(`${f}T00:00:00Z`)))) {
      throw new BadRequestException({ codigo: 'FECHA_INVALIDA', mensaje: 'Las fechas deben ser AAAA-MM-DD' });
    }
    if (dto.activo === false) return;
    const otras = (await this.listar()).filter((e) => e.activo && (excepto === undefined || e.id !== Number(excepto)));
    const dia = dto.diasSemana.find((d) => otras.some((e) => e.diasSemana.includes(d)));
    const fecha = dto.fechas.find((f) => otras.some((e) => e.fechas.includes(f)));
    if (dia !== undefined || fecha !== undefined) {
      throw new ConflictException({ codigo: 'ESCALA_REPETIDA', mensaje: 'Ese día o esa fecha ya está en otra escala activa. Quítalo de allí primero.' });
    }
  }

  private async auditar(accion: string, usuario: UsuarioAutenticado, ip: string | undefined, id: bigint, datos: Record<string, unknown>) {
    await this.auditoria?.registrar(
      { categoria: 'CAMBIO', modulo: 'planilla', accion, resultado: 'OK', entidad: 'bono_escala', entidadId: Number(id), ...datos, partyId: usuario.partyId, ip } as any,
    );
  }
}

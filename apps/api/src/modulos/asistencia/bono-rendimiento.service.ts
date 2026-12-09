import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { SIN_ABANDONADOS_EN_LINEA } from '../../comun/pago-online-pendiente';
import { finDiaLimaIso, hoyLimaIso, inicioDiaLimaIso, sumarDiasIso } from '../../comun/fechas-lima';
import { UsuarioAutenticado } from '../acceso/acceso.tipos';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { jornadaDe } from './asistencia.calculo';
import { EscalaBono, escalaDelDia, estadoDelDia, validarNiveles } from './bono-rendimiento.calculo';

/** Clave del parámetro con el interruptor del bono. */
export const CLAVE_BONO_ACTIVO = 'bono.rendimiento';
export type ModoBono = 'APAGADO' | 'SIMULADO' | 'PRENDIDO';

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

  /**
   * Interruptor del bono (parámetro `bono.rendimiento`), apagado por defecto. Tres modos:
   * APAGADO = nada; SIMULADO = el ADMIN ve el progreso (venta, nivel, bono que se habría repartido) sin fijar días,
   * sin meta para el personal y sin sumar nada a la planilla; PRENDIDO = funciona de verdad.
   */
  async interruptor(): Promise<{ modo: ModoBono; activo: boolean; desde: string | null }> {
    const fila = await this.prisma.parametro.findUnique({ where: { clave: CLAVE_BONO_ACTIVO } });
    const v = (fila?.valor ?? {}) as { modo?: unknown; activo?: unknown; desde?: unknown };
    const modo: ModoBono = v.modo === 'SIMULADO' || v.modo === 'PRENDIDO' ? v.modo : v.activo === true ? 'PRENDIDO' : 'APAGADO';
    return { modo, activo: modo === 'PRENDIDO', desde: typeof v.desde === 'string' ? v.desde : null };
  }

  /** true solo si está PRENDIDO de verdad (meta para el personal, días fijados y pago en planilla). */
  async activo(): Promise<boolean> {
    return (await this.interruptor()).modo === 'PRENDIDO';
  }

  /** Cambia el modo. Al pasar a SIMULADO o PRENDIDO desde otro modo, solo cuentan los días desde hoy. */
  async cambiarModo(modo: ModoBono, usuario: UsuarioAutenticado, ip?: string) {
    const antes = await this.interruptor();
    const desde = modo === 'APAGADO' ? antes.desde : antes.modo === modo && antes.desde ? antes.desde : hoyLimaIso();
    await this.prisma.parametro.upsert({
      where: { clave: CLAVE_BONO_ACTIVO },
      create: { clave: CLAVE_BONO_ACTIVO, valor: { modo, desde } as any },
      update: { valor: { modo, desde } as any },
    });
    await this.auditar(`BONO_${modo}`, usuario, ip, 0n, { antes, despues: { modo, desde } });
    return { modo, activo: modo === 'PRENDIDO', desde };
  }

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

  /**
   * Meta en vivo del día: nivel actual, lo que falta para el siguiente y el avance (%) hacia él. PRENDIDO: la ve quien marcó
   * asistencia hoy (y el administrador, que no marca). SIMULADO: solo el administrador, con `simulado: true`, para probar el
   * avance sin que el personal vea metas todavía. Nunca devuelve la venta ni los montos del bono. Sin escala, `visible: false`.
   */
  async metaEnVivo(partyId: bigint, ahora = new Date(), esAdmin = false) {
    const { modo } = await this.interruptor();
    if (modo === 'APAGADO' || (modo === 'SIMULADO' && !esAdmin)) return { visible: false as const };
    if (!esAdmin) {
      const { jornada } = jornadaDe(ahora);
      const marco = await this.prisma.asistenciaMarca.findFirst({ where: { party_id: partyId, jornada: fechaDb(jornada), estado: { not: 'ANULADA' } }, select: { id: true } });
      if (!marco) return { visible: false as const };
    }
    const e = await this.estado(hoyLimaIso(ahora));
    if (!e.escala) return { visible: false as const };
    // Avance hacia el siguiente nivel (sobre cero); en el nivel más alto, 100
    const porcentaje = e.siguiente ? Math.min(99, Math.max(0, Math.floor((e.venta / e.siguiente.ventaMinima) * 100))) : 100;
    // Banderas: un tramo por nivel, del mismo ancho (así no se deduce el monto de cada nivel); la barra llena cada tramo según
    // lo avanzado entre un nivel y el siguiente. Los montos y la venta solo los recibe el administrador.
    const escala = escalaDelDia(hoyLimaIso(ahora), await this.listar());
    const ordenados = [...(escala?.niveles ?? [])].sort((x, y) => x.ventaMinima - y.ventaMinima);
    let avanceBarra = 0;
    ordenados.forEach((n, i) => {
      const piso = i === 0 ? 0 : ordenados[i - 1].ventaMinima;
      avanceBarra += Math.min(1, Math.max(0, (e.venta - piso) / (n.ventaMinima - piso)));
    });
    avanceBarra = ordenados.length ? Math.round((avanceBarra / ordenados.length) * 100) : 0;
    const niveles = ordenados.map((n) => ({ nombre: n.nombre, alcanzado: e.venta >= n.ventaMinima, ...(esAdmin ? { ventaMinima: n.ventaMinima, bono: n.bono } : {}) }));
    return { visible: true as const, simulado: modo === 'SIMULADO', nivel: e.nivel?.nombre ?? null, siguiente: e.siguiente?.nombre ?? null, falta: e.falta, porcentaje, avanceBarra, niveles, ...(esAdmin ? { venta: e.venta } : {}) };
  }

  /** Primer día cubierto por el bono: el de la creación de la primera escala (no se pagan días anteriores). */
  private async inicio(): Promise<string | null> {
    const e = await this.prisma.bonoEscala.findFirst({ orderBy: { creado_en: 'asc' }, select: { creado_en: true } });
    if (!e) return null;
    const { modo, desde } = await this.interruptor();
    if (modo === 'APAGADO') return null; // apagado: no hay días que mostrar ni fijar
    const primero = hoyLimaIso(e.creado_en);
    return desde && desde > primero ? desde : primero;
  }

  /**
   * Fija el resultado definitivo de los días con la caja ya cerrada (desde que hay escalas) que aún no lo tienen.
   * Es idempotente: un día fijado no se vuelve a tocar, así una devolución tardía no cambia lo pagado.
   */
  async fijarDiasCerrados(desde: string, hasta: string): Promise<void> {
    if (!(await this.activo())) return; // simulado o apagado: no se fija ni se escribe nada
    const inicio = await this.inicio();
    if (!inicio) return;
    const piso = desde > inicio ? desde : inicio;
    if (piso > hasta) return;
    const [cajas, hechos, escalas] = await Promise.all([
      this.prisma.caja.findMany({ where: { estado: { not: 'ABIERTA' }, fecha: { gte: fechaDb(piso), lte: fechaDb(hasta) } }, select: { fecha: true } }),
      this.prisma.bonoRendimientoDia.findMany({ where: { fecha: { gte: fechaDb(piso), lte: fechaDb(hasta) } }, select: { fecha: true } }),
      this.listar(),
    ]);
    const ya = new Set(hechos.map((h) => isoDe(h.fecha)));
    for (const c of cajas) {
      const f = isoDe(c.fecha);
      if (!ya.has(f)) await this.fijar(f, escalas, 'CIERRE');
    }
  }

  private async fijar(fecha: string, escalas: EscalaBono[], origen: 'CIERRE' | 'FORZADO', usuario?: UsuarioAutenticado, motivo?: string) {
    const escala = escalaDelDia(fecha, escalas);
    const venta = escala ? await this.ventaDelDia(fecha) : 0;
    const e = estadoDelDia(venta, escala);
    await this.prisma.bonoRendimientoDia.createMany({
      data: [{ fecha: fechaDb(fecha), escala_id: escala ? BigInt(escala.id) : null, escala_nombre: escala?.nombre ?? null, nivel_nombre: e.nivel?.nombre ?? null, venta, bono_total: e.nivel?.bono ?? 0, origen, motivo: motivo ?? null, fijado_por: usuario?.partyId ?? null }],
      skipDuplicates: true,
    });
  }

  /** El ADMIN confirma un día cuya caja no se cerró: queda fijado como FORZADO con su motivo. */
  async forzarDia(fecha: string, motivoTxt: string, usuario: UsuarioAutenticado, ip?: string) {
    const motivo = (motivoTxt ?? '').trim();
    if (motivo.length < 10) throw new BadRequestException({ codigo: 'MOTIVO_REQUERIDO', mensaje: 'Escribe el motivo (mínimo 10 letras)' });
    if (!(await this.activo())) throw new BadRequestException({ codigo: 'BONO_NO_PRENDIDO', mensaje: 'El bono no está prendido: no se puede confirmar un día' });
    if (fecha >= hoyLimaIso()) throw new BadRequestException({ codigo: 'DIA_EN_CURSO', mensaje: 'Solo se puede confirmar un día que ya terminó' });
    if (await this.prisma.bonoRendimientoDia.findUnique({ where: { fecha: fechaDb(fecha) } })) {
      throw new ConflictException({ codigo: 'DIA_YA_FIJADO', mensaje: 'Ese día ya tiene su bono definitivo' });
    }
    await this.fijar(fecha, await this.listar(), 'FORZADO', usuario, motivo);
    const fila = await this.prisma.bonoRendimientoDia.findUnique({ where: { fecha: fechaDb(fecha) } });
    await this.auditar('FORZAR_DIA_BONO', usuario, ip, fila!.id, { despues: { fecha, motivo, bono: Number(fila!.bono_total) } });
    return this.aDia(fila!);
  }

  private aDia(f: any) {
    return { fecha: isoDe(f.fecha), estado: f.origen === 'FORZADO' ? 'FORZADO' : 'DEFINITIVO', escala: f.escala_nombre as string | null, nivel: f.nivel_nombre as string | null, venta: Number(f.venta), bono: Number(f.bono_total), motivo: f.motivo as string | null };
  }

  /** Estado de cada día de un rango (más reciente primero): definitivo, forzado, pendiente de cierre o en curso. */
  async dias(desde: string, hasta: string) {
    await this.fijarDiasCerrados(desde, hasta);
    const [filas, escalas, inicio] = await Promise.all([
      this.prisma.bonoRendimientoDia.findMany({ where: { fecha: { gte: fechaDb(desde), lte: fechaDb(hasta) } } }),
      this.listar(),
      this.inicio(),
    ]);
    const fijados = new Map(filas.map((f) => [isoDe(f.fecha), this.aDia(f)]));
    const hoy = hoyLimaIso();
    const simulado = (await this.interruptor()).modo === 'SIMULADO';
    const salida: Array<ReturnType<BonoRendimientoService['aDia']> | { fecha: string; estado: 'PENDIENTE_CIERRE' | 'EN_CURSO' | 'SIMULADO'; escala: string | null; nivel: string | null; venta: number; bono: number; motivo: null }> = [];
    for (let f = hasta; f >= desde; f = sumarDiasIso(f, -1)) {
      if (!inicio || f < inicio) break;
      const fijo = fijados.get(f);
      if (fijo) { salida.push(fijo); continue; }
      const escala = escalaDelDia(f, escalas);
      if (!escala) continue;
      const e = estadoDelDia(await this.ventaDelDia(f), escala);
      salida.push({ fecha: f, estado: simulado ? 'SIMULADO' : f >= hoy ? 'EN_CURSO' : 'PENDIENTE_CIERRE', escala: escala.nombre, nivel: e.nivel?.nombre ?? null, venta: e.venta, bono: e.nivel?.bono ?? 0, motivo: null });
    }
    return salida;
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

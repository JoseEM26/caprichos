import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { obtenerFechaHoraLima } from '../local/local.util';
import {
  aCentimos,
  bloquearCaja,
  calcularMontosCaja,
  enPesos,
  errorCajaAnteriorAbierta,
  esCentimosValidos,
  mapearCobrosCaja,
  mapearMovimientosCaja,
} from './caja.calculo';
import { rangoDiaCaja, sumarDevolucionesDigitales } from '../cierre/cierre.util';
import { armarCulqiCierre, devueltoCulqiDelDia } from '../cierre/culqi-cierre.util';
import { AbrirCajaDto } from './dto/abrir-caja.dto';
import { CrearMovimientoDto } from './dto/movimiento.dto';
import { AnularMovimientoDto } from './dto/anular-movimiento.dto';

/** Estado de la caja del día. Los totales y el efectivo esperado solo los recibe el administrador. */
export interface EstadoCajaDia {
  caja: {
    id: string;
    fecha: string;
    apertura: number;
    estado: string;
    abierta_por: string;
    cerrada_por: string | null;
    cerrada_en: Date | null;
  } | null;
  abierta: boolean;
  /** Monto inicial oficial (S/): precarga la apertura. */
  montoInicialOficial?: number;
  // Caja de un día anterior que sigue abierta (solo la fecha, sin montos): la ven todos los roles
  cajaAnteriorAbierta?: { fecha: string } | null;
  cobrados?: Array<{
    pedidoId: string;
    codigo: string;
    cliente: string | null;
    total: number;
    medios: string[];
    en: Date;
  }>;
  totalesPorMedio?: Record<string, number>;
  resumen?: {
    apertura: number;
    cobrosEfectivo: number;
    vueltosEfectivo: number;
    ingresos: number;
    egresos: number;
    liquidadoRepartidores: number;
  };
  efectivoEsperado?: number;
}

@Injectable()
export class CajaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Monto inicial oficial (S/) de Configuración; 0 si no está definido o es inválido. */
  async obtenerMontoInicialOficial(): Promise<number> {
    const p = await this.prisma.parametro.findUnique({ where: { clave: 'caja_monto_inicial' } });
    const n = Number(p?.valor);
    return Number.isFinite(n) && n >= 0 && esCentimosValidos(n) ? n : 0;
  }

  private parsearId(id: bigint | string | number): bigint {
    try {
      return BigInt(id);
    } catch {
      throw new BadRequestException({
        codigo: 'ID_INVALIDO',
        mensaje: 'El identificador no es válido',
      });
    }
  }

  /**
   * Retorna la fecha normalizada del día de hoy en Lima a medianoche UTC (para @db.Date).
   */
  obtenerFechaHoyLima(): { fechaDate: Date; fechaIso: string } {
    const { fechaIso } = obtenerFechaHoraLima();
    const fechaDate = new Date(`${fechaIso}T00:00:00.000Z`);
    return { fechaDate, fechaIso };
  }

  /**
   * Abre la caja del día con monto inicial en soles.
   * Solo permite una caja por día (409 CAJA_YA_ABIERTA).
   */
  async abrirCaja(dto: AbrirCajaDto, usuario: any, ip?: string) {
    const { fechaDate, fechaIso } = this.obtenerFechaHoyLima();

    const montoOficial = await this.obtenerMontoInicialOficial();
    const aperturaMonto =
      dto?.apertura !== undefined && dto?.apertura !== null
        ? Number(dto.apertura)
        : montoOficial;

    if (isNaN(aperturaMonto) || aperturaMonto < 0) {
      throw new BadRequestException({
        codigo: 'MONTO_INVALIDO',
        mensaje: 'El monto de apertura no puede ser negativo',
      });
    }

    if (!esCentimosValidos(aperturaMonto)) {
      throw new BadRequestException({
        codigo: 'MONTO_INVALIDO',
        mensaje: 'El monto de apertura admite como máximo dos decimales',
      });
    }

    // Validar si ya existe una caja registrada para hoy (abierta o cerrada)
    const existente = await this.prisma.caja.findUnique({
      where: { fecha: fechaDate },
    });

    if (existente) {
      throw new HttpException(
        {
          codigo: 'CAJA_YA_ABIERTA',
          mensaje: 'Ya existe una caja registrada para el día de hoy',
        },
        HttpStatus.CONFLICT,
      );
    }

    // una caja de un día anterior sin cerrar bloquea la de hoy: se pide cerrarla primero (arqueo ciego)
    const errorAnterior = await errorCajaAnteriorAbierta(this.prisma);
    if (errorAnterior) {
      throw errorAnterior;
    }

    let caja;
    try {
      caja = await this.prisma.caja.create({
        data: {
          fecha: fechaDate,
          apertura: new Prisma.Decimal(aperturaMonto),
          estado: 'ABIERTA',
          abierta_por: BigInt(usuario.partyId),
        },
      });
    } catch (e: any) {
      // dos aperturas a la vez: la segunda choca con la fecha única o con la caja abierta única
      if (e?.code === 'P2002') {
        throw new HttpException(
          {
            codigo: 'CAJA_YA_ABIERTA',
            mensaje: 'Ya existe una caja registrada para el día de hoy',
          },
          HttpStatus.CONFLICT,
        );
      }
      throw e;
    }

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'caja',
      accion: 'ABRIR_CAJA',
      resultado: 'OK',
      entidad: 'caja',
      entidadId: caja.id,
      partyId: usuario?.partyId ? BigInt(usuario.partyId) : undefined,
      despues: {
        id: caja.id.toString(),
        fecha: fechaIso,
        apertura: Number(caja.apertura),
        estado: caja.estado,
        montoOficial,
        distintoDelOficial: aCentimos(aperturaMonto) !== aCentimos(montoOficial),
        abiertaPor: usuario?.partyId ? String(usuario.partyId) : null,
      },
      ip,
    });

    return {
      id: caja.id.toString(),
      fecha: fechaIso,
      apertura: Number(caja.apertura),
      estado: caja.estado,
      abierta_por: caja.abierta_por.toString(),
      cerrada_por: null,
      cerrada_en: null,
    };
  }

  /**
   * Estado de la caja del día. Solo el administrador ve los totales y el efectivo esperado
   * (cierre ciego para el cajero, DT-61): el resto recibe únicamente si la caja está abierta.
   */
  async obtenerCajaActual(usuario?: any): Promise<EstadoCajaDia> {
    const { fechaDate, fechaIso } = this.obtenerFechaHoyLima();

    const caja = await this.prisma.caja.findUnique({
      where: { fecha: fechaDate },
      include: {
        cobros: {
          include: { pagos: true, pedido: { select: { codigo: true, cliente_nombre: true } } },
        },
        movimientos: true,
      },
    });

    if (!caja) {
      const anterior = await this.prisma.caja.findFirst({
        where: { estado: 'ABIERTA' },
        select: { fecha: true },
      });
      return {
        caja: null,
        abierta: false,
        montoInicialOficial: await this.obtenerMontoInicialOficial(),
        cajaAnteriorAbierta: anterior
          ? { fecha: anterior.fecha.toISOString().slice(0, 10) }
          : null,
        ...(usuario?.rol === 'ADMIN' ? this.resumenVacio() : {}),
      };
    }

    const estado = {
      caja: {
        id: caja.id.toString(),
        fecha: fechaIso,
        apertura: enPesos(aCentimos(caja.apertura)),
        estado: caja.estado,
        abierta_por: caja.abierta_por.toString(),
        cerrada_por: caja.cerrada_por ? caja.cerrada_por.toString() : null,
        cerrada_en: caja.cerrada_en,
      },
      abierta: caja.estado === 'ABIERTA',
      // Pedidos cobrados en esta caja (sin montos esperados): los ve cualquier rol que abre la caja
      cobrados: mapearCobrosCaja(caja.cobros),
    };

    if (usuario?.rol !== 'ADMIN') {
      return estado;
    }

    let vueltosEfectivo = 0;
    for (const cobro of caja.cobros) {
      if (cobro.anulado_en) continue;
      for (const pago of cobro.pagos) {
        if ((pago.medio || '').toUpperCase() === 'EFECTIVO' && pago.vuelto) vueltosEfectivo += aCentimos(pago.vuelto);
      }
    }

    let ingresos = 0;
    let egresos = 0;
    for (const mov of caja.movimientos) {
      if (mov.anulado_en) continue;
      if (mov.tipo === 'INGRESO') ingresos += aCentimos(mov.monto);
      else if (mov.tipo === 'EGRESO') egresos += aCentimos(mov.monto);
    }

    const montos = await calcularMontosCaja(this.prisma, caja);
    const totalesPorMedio = await this.totalesPorMedioDelDia(caja, montos);

    return {
      ...estado,
      totalesPorMedio,
      resumen: {
        apertura: enPesos(aCentimos(caja.apertura)),
        // Igual que el Cierre: venta en efectivo + su propina (esa plata está en la caja)
        cobrosEfectivo: enPesos(aCentimos(montos.ventasEfectivo) + aCentimos(montos.propinasEfectivo)),
        vueltosEfectivo: enPesos(vueltosEfectivo),
        ingresos: enPesos(ingresos),
        egresos: enPesos(egresos),
        liquidadoRepartidores: montos.liquidadoEfectivo,
      },
      efectivoEsperado: montos.esperadoEfectivo,
    };
  }

  /**
   * Totales por medio del resumen: los mismos del Cierre (monto + propina, Culqi aparte, menos devoluciones del día),
   * a partir de calcularMontosCaja. Los cobros por Culqi salen en YAPE_CULQI / TARJETA_CULQI solo si los hubo.
   */
  private async totalesPorMedioDelDia(caja: { id: bigint; fecha: Date }, montos: Awaited<ReturnType<typeof calcularMontosCaja>>) {
    const { inicio, fin } = rangoDiaCaja(caja.fecha);
    const filas = (await this.prisma.devolucionPedido?.findMany({
      where: { creado_en: { gte: inicio, lt: fin } },
      select: { pedido_id: true, medio: true, monto_devuelto: true, creado_en: true },
    })) ?? [];
    const anuladosAqui = new Set(
      ((await this.prisma.cobro.findMany({ where: { caja_id: caja.id, anulado_en: { not: null } }, select: { pedido_id: true, anulado_en: true } })) as any[])
        .filter((c) => c.anulado_en != null)
        .map((c) => String(c.pedido_id)),
    );
    const dev = sumarDevolucionesDigitales(filas.filter((f: any) => !anuladosAqui.has(String(f.pedido_id))), inicio, fin);
    const culqi = armarCulqiCierre(
      { yape: montos.sistemaYapeCulqi, tarjeta: montos.sistemaTarjetaCulqi },
      this.prisma.pagoOnlineIntento ? await devueltoCulqiDelDia(this.prisma as any, inicio, fin) : { yape: 0, tarjeta: 0 },
    );
    const neto = (bruto: number, devuelto: number) => enPesos(aCentimos(bruto) - aCentimos(devuelto));
    return {
      EFECTIVO: enPesos(aCentimos(montos.ventasEfectivo) + aCentimos(montos.propinasEfectivo)),
      YAPE: neto(montos.sistemaYape, dev.yape),
      PLIN: neto(montos.sistemaPlin, dev.plin),
      TARJETA: neto(montos.sistemaTarjeta, dev.tarjeta),
      TRANSFERENCIA: neto(montos.sistemaTransferencia, dev.transferencia),
      ...(culqi.cobradoYape > 0 ? { YAPE_CULQI: culqi.yape } : {}),
      ...(culqi.cobradoTarjeta > 0 ? { TARJETA_CULQI: culqi.tarjeta } : {}),
    };
  }

  private resumenVacio(): Omit<EstadoCajaDia, 'caja' | 'abierta'> {
    return {
      totalesPorMedio: {
        EFECTIVO: 0,
        YAPE: 0,
        PLIN: 0,
        TARJETA: 0,
        TRANSFERENCIA: 0,
      },
      resumen: {
        apertura: 0,
        cobrosEfectivo: 0,
        vueltosEfectivo: 0,
        ingresos: 0,
        egresos: 0,
        liquidadoRepartidores: 0,
      },
      efectivoEsperado: 0,
    };
  }

  /**
   * Registra un ingreso o egreso en la caja chica.
   */
  async crearMovimiento(dto: CrearMovimientoDto, usuario: any, ip?: string) {
    if (!esCentimosValidos(dto.monto)) {
      throw new BadRequestException({
        codigo: 'MONTO_INVALIDO',
        mensaje: 'El monto admite como máximo dos decimales',
      });
    }

    const { fechaDate } = this.obtenerFechaHoyLima();

    const caja = await this.prisma.caja.findUnique({
      where: { fecha: fechaDate },
    });

    if (!caja) {
      throw await this.errorCajaNoAbierta();
    }

    const mov = await this.prisma.$transaction(async (tx) => {
      const cajaBloqueada = await bloquearCaja(tx, caja.id);
      if (!cajaBloqueada || cajaBloqueada.estado !== 'ABIERTA') {
        throw await this.errorCajaNoAbierta();
      }

      return tx.movimientoCaja.create({
        data: {
          caja_id: caja.id,
          tipo: dto.tipo,
          monto: new Prisma.Decimal(dto.monto),
          motivo: dto.motivo.trim(),
        },
      });
    });

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'caja',
      accion: 'CREAR_MOVIMIENTO',
      resultado: 'OK',
      entidad: 'movimiento_caja',
      entidadId: mov.id,
      partyId: usuario?.partyId ? BigInt(usuario.partyId) : undefined,
      despues: {
        id: mov.id.toString(),
        caja_id: caja.id.toString(),
        tipo: mov.tipo,
        monto: Number(mov.monto),
        motivo: mov.motivo,
      },
      ip,
    });

    return {
      id: mov.id.toString(),
      caja_id: mov.caja_id.toString(),
      tipo: mov.tipo,
      monto: Number(mov.monto),
      motivo: mov.motivo,
      anulado_en: null,
      motivo_anulacion: null,
    };
  }

  private async errorCajaNoAbierta() {
    return (
      (await errorCajaAnteriorAbierta(this.prisma)) ??
      new HttpException(
        {
          codigo: 'CAJA_CERRADA',
          mensaje: 'No hay una caja abierta para registrar movimientos',
        },
        HttpStatus.CONFLICT,
      )
    );
  }

  /**
   * Lista los movimientos de la caja chica del día.
   */
  async listarMovimientos() {
    const { fechaDate } = this.obtenerFechaHoyLima();

    const caja = await this.prisma.caja.findUnique({
      where: { fecha: fechaDate },
    });

    if (!caja) {
      return [];
    }

    const movimientos = await this.prisma.movimientoCaja.findMany({
      where: { caja_id: caja.id },
      orderBy: { id: 'asc' },
    });

    return mapearMovimientosCaja(movimientos);
  }

  /**
   * Anula un movimiento de caja chico con motivo (no se borra físicamente, RN-CAP-014).
   * Solo con la caja abierta: un cierre no se edita (RN-CAP-080).
   */
  async anularMovimiento(
    id: bigint | string | number,
    dto: AnularMovimientoDto,
    usuario: any,
    ip?: string,
  ) {
    const movimientoId = this.parsearId(id);

    const movPrevio = await this.prisma.movimientoCaja.findUnique({
      where: { id: movimientoId },
    });

    if (!movPrevio) {
      throw new HttpException(
        {
          codigo: 'MOVIMIENTO_NO_ENCONTRADO',
          mensaje: 'El movimiento de caja no existe',
        },
        HttpStatus.NOT_FOUND,
      );
    }

    if (movPrevio.anulado_en) {
      throw new HttpException(
        {
          codigo: 'MOVIMIENTO_YA_ANULADO',
          mensaje: 'El movimiento de caja ya fue anulado',
        },
        HttpStatus.CONFLICT,
      );
    }

    // Los movimientos que genera el sistema (devoluciones, ajustes de cobro anulado, pagos de crédito del personal) se deshacen
    // por su propio flujo: anularlos a mano descuadra caja contra devoluciones/créditos.
    if (/^(Devoluci[oó]n|Anulaci[oó]n de cobro|Pago de cr[eé]dito del personal|Informativo:|Cobro de env[ií]o)/i.test(movPrevio.motivo ?? '')) {
      throw new HttpException(
        {
          codigo: 'MOVIMIENTO_DE_SISTEMA',
          mensaje: 'Este movimiento lo generó el sistema (devolución, anulación o pago de crédito): se deshace desde su propio flujo, no desde aquí.',
        },
        HttpStatus.CONFLICT,
      );
    }

    const ahora = new Date();

    const { mov, actualizado } = await this.prisma.$transaction(async (tx) => {
      const caja = await bloquearCaja(tx, movPrevio.caja_id);
      if (!caja || caja.estado !== 'ABIERTA') {
        throw new HttpException(
          {
            codigo: 'CAJA_CERRADA',
            mensaje: 'Solo se puede anular un movimiento de una caja abierta',
          },
          HttpStatus.CONFLICT,
        );
      }

      const actual = await tx.movimientoCaja.findUnique({ where: { id: movimientoId } });
      if (actual?.anulado_en) {
        throw new HttpException(
          {
            codigo: 'MOVIMIENTO_YA_ANULADO',
            mensaje: 'El movimiento de caja ya fue anulado',
          },
          HttpStatus.CONFLICT,
        );
      }

      const anulado = await tx.movimientoCaja.update({
        where: { id: movimientoId },
        data: {
          anulado_en: ahora,
          motivo_anulacion: dto.motivo.trim(),
        },
      });
      return { mov: actual ?? movPrevio, actualizado: anulado };
    });

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'caja',
      accion: 'ANULAR_MOVIMIENTO',
      resultado: 'OK',
      entidad: 'movimiento_caja',
      entidadId: mov.id,
      partyId: usuario?.partyId ? BigInt(usuario.partyId) : undefined,
      motivo: dto.motivo.trim(),
      antes: {
        anulado_en: null,
        motivo_anulacion: null,
      },
      despues: {
        anulado_en: ahora.toISOString(),
        motivo_anulacion: dto.motivo.trim(),
      },
      ip,
    });

    return {
      id: actualizado.id.toString(),
      caja_id: actualizado.caja_id.toString(),
      tipo: actualizado.tipo,
      monto: Number(actualizado.monto),
      motivo: actualizado.motivo,
      anulado_en: actualizado.anulado_en,
      motivo_anulacion: actualizado.motivo_anulacion,
    };
  }
}

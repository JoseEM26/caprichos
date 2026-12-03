import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { obtenerFechaHoraLima } from '../local/local.util';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { EventosGateway } from '../../comun/socket/eventos.gateway';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { UsuarioAutenticado } from '../acceso/acceso.tipos';
import { aCentimos, bloquearCaja, cobroVigente, enPesos } from '../caja/caja.calculo';
import { PlanPagoItem } from '../pedidos/pago-plan.service';
import { PuntosService } from '../clientes/puntos.service';
import { cerrarValidarPagoDePedido } from '../chatbot/conversacion/validar-pago-salida.util';
import { AjustarPagoService } from './ajustar-pago.service';
import { nombresDePartes } from './devolucion-pedido.util';
import { ACCIONES_VERIFICACION, ResolverVerificacionDto } from './dto/resolver-verificacion.dto';

const NOMBRE_ESTADO: Record<string, string> = { CONFIRMAR: 'CONFIRMADO', CORREGIR: 'CORREGIDO', RECHAZAR: 'RECHAZADO' };

/**
 * Alerta «VERIFICAR COBRO»: Caja la resuelve con tres acciones. Permiso: pedidos/validar_cambio_cobro (Caja, Admin y
 * Supervisor; el repartidor no lo tiene). Todo queda en el historial del pedido y en la auditoría con el nombre de quien resuelve.
 *  - CONFIRMAR: el cobro es válido (nota = n.º de lote u operación del POS o de la captura). Solo deja de ser «por verificar».
 *  - CORREGIR: cambia el medio real; el cambio de dinero lo hace AjustarPagoService (misma lógica que Pedidos).
 *  - RECHAZAR: ese cobro no existió; el monto vuelve a EFECTIVO (deuda normal de contra entrega del repartidor).
 */
@Injectable()
export class VerificarCobroService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly ajustar: AjustarPagoService,
    @Optional() private readonly eventosGateway?: EventosGateway,
    @Optional() private readonly puntosService?: PuntosService,
  ) {}

  /** Alertas pendientes (banda de Caja y detalle del cierre). */
  async pendientes() {
    const filas = await this.prisma.cobroVerificacion.findMany({
      where: { estado: 'PENDIENTE', pedido: { estado: { not: 'ANULADO' } } },
      orderBy: { creado_en: 'asc' },
      include: { pedido: { select: { codigo: true, cliente_nombre: true, repartidor_party_id: true, liquidado_en: true, cobros: { where: { anulado_en: null }, select: { id: true } } } } },
    });
    const nombres = await nombresDePartes(this.prisma, filas.map((f) => f.pedido.repartidor_party_id ?? f.repartidor_party_id).filter((x): x is bigint => x != null));
    return filas.map((f) => ({
      id: String(f.id),
      pedidoId: String(f.pedido_id),
      codigo: f.pedido.codigo,
      cliente: f.pedido.cliente_nombre,
      repartidor: nombres.get(String(f.pedido.repartidor_party_id ?? f.repartidor_party_id)) ?? null,
      medio: f.medio,
      monto: Number(f.monto),
      motivo: f.motivo,
      sinCaptura: f.sin_captura,
      creadoEn: f.creado_en,
      enCaja: (f.pedido.cobros ?? []).length > 0,
      liquidado: f.pedido.liquidado_en != null,
    }));
  }

  async resolver(idRaw: string, dto: Partial<ResolverVerificacionDto>, usuario: UsuarioAutenticado, ip?: string) {
    if (!/^\d+$/.test(String(idRaw ?? ''))) throw new BadRequestException({ codigo: 'ID_INVALIDO', mensaje: 'El identificador no es válido' });
    const id = BigInt(idRaw);
    const accion = String(dto?.accion ?? '').toUpperCase() as (typeof ACCIONES_VERIFICACION)[number];
    if (!ACCIONES_VERIFICACION.includes(accion)) {
      throw new BadRequestException({ codigo: 'ACCION_INVALIDA', mensaje: 'La acción debe ser CONFIRMAR, CORREGIR o RECHAZAR' });
    }
    const nota = typeof dto?.nota === 'string' ? dto.nota.trim().slice(0, 160) : '';
    if (accion === 'CONFIRMAR' && nota.length < 3) {
      throw new BadRequestException({ codigo: 'NOTA_REQUERIDA', mensaje: 'Escribe el n.º de lote u operación del POS o de la captura para confirmar' });
    }
    const fila = await this.prisma.cobroVerificacion.findUnique({ where: { id } });
    if (!fila) throw new NotFoundException({ codigo: 'VERIFICACION_NO_ENCONTRADA', mensaje: 'La alerta no existe' });
    if (fila.estado !== 'PENDIENTE') throw new ConflictException({ codigo: 'VERIFICACION_YA_RESUELTA', mensaje: 'Esta alerta ya fue resuelta' });
    const medioReal = accion === 'RECHAZAR' ? 'EFECTIVO' : accion === 'CORREGIR' ? String(dto?.medioReal ?? '').toUpperCase() : fila.medio;
    if (accion === 'CORREGIR' && (!medioReal || medioReal === fila.medio)) {
      throw new BadRequestException({ codigo: 'MEDIO_REAL_REQUERIDO', mensaje: 'Elige el medio real del cobro (distinto del declarado)' });
    }

    const partyId = BigInt(usuario.partyId);
    const nombre = (await nombresDePartes(this.prisma, [partyId])).get(String(partyId)) ?? null;
    const pedidoId = fila.pedido_id;
    const pedido = await this.prisma.pedido.findUnique({ where: { id: pedidoId }, select: { codigo: true, estado: true, pago_estado: true, repartidor_party_id: true } });
    if (!pedido) throw new NotFoundException({ codigo: 'PEDIDO_NO_ENCONTRADO', mensaje: 'Pedido no encontrado' });
    // Quien cobró no verifica su propio cobro (un usuario con APOYO_DELIVERY y a la vez CAJERO podría)
    if (pedido.repartidor_party_id != null && pedido.repartidor_party_id === partyId) {
      throw new ForbiddenException({ codigo: 'NO_VERIFICA_SU_COBRO', mensaje: 'Otra persona de Caja debe verificar un cobro que hiciste tú' });
    }

    if (accion === 'CONFIRMAR') {
      await this.prisma.$transaction(async (tx) => {
        const r = await tx.cobroVerificacion.updateMany({
          where: { id, estado: 'PENDIENTE' },
          data: { estado: 'CONFIRMADO', resuelto_por_party_id: partyId, resuelto_en: new Date(), nota, medio_final: fila.medio },
        });
        if (r.count !== 1) throw new ConflictException({ codigo: 'VERIFICACION_YA_RESUELTA', mensaje: 'Esta alerta ya fue resuelta' });
        await tx.pedidoEstadoHistorial.create({
          data: {
            pedido_id: pedidoId,
            estado_anterior: pedido.estado,
            estado_nuevo: pedido.estado,
            motivo: `Cobro verificado por ${nombre ?? 'Caja'}: ${fila.medio} ${Number(fila.monto).toFixed(2)} confirmado (${nota})`,
            por_party_id: partyId,
          },
        });
      });
    } else {
      const plan = await this.planConMedioCambiado(pedidoId, fila.medio, medioReal);
      await this.ajustar.ajustar(
        String(pedidoId),
        { plan, motivo: `Verificación de cobro ${accion === 'RECHAZAR' ? 'rechazada' : 'corregida'}${nota ? `: ${nota}` : ''}`.slice(0, 120) },
        usuario,
        ip,
        'CAJA',
      );
      await this.prisma.$transaction(async (tx) => {
        await this.corregirCobroAsentado(tx, pedidoId, fila.medio, medioReal);
        // ajustar() ya pudo cerrarla como REEMPLAZADA; no se pisa una CONFIRMADA/CORREGIDA/RECHAZADA por otra persona
        await tx.cobroVerificacion.updateMany({
          where: { id, estado: { in: ['PENDIENTE', 'REEMPLAZADA'] } },
          data: { estado: NOMBRE_ESTADO[accion], resuelto_por_party_id: partyId, resuelto_en: new Date(), nota: nota || null, medio_final: medioReal },
        });
      });
    }

    if (accion !== 'RECHAZAR') await this.asentarCobroDigital(pedidoId, partyId);

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'caja',
      accion: `${accion}_VERIFICACION_COBRO`,
      resultado: 'OK',
      entidad: 'pedido',
      entidadId: pedidoId,
      motivo: nota || undefined,
      antes: { medio: fila.medio, monto: Number(fila.monto) },
      despues: { estado: NOMBRE_ESTADO[accion], medio_final: medioReal, resuelto_por: nombre },
      partyId,
      ip,
    });
    this.eventosGateway?.emitirAdmin('pedido:pago', { id: pedidoId.toString(), codigo: pedido.codigo, pago_estado: pedido.pago_estado, cambio: 'cobro_verificado' });
    this.eventosGateway?.emitirAdmin('cobro-verificar:resuelto', { id: String(id), pedidoId: String(pedidoId), estado: NOMBRE_ESTADO[accion] });
    return { ok: true, id: String(id), estado: NOMBRE_ESTADO[accion], medioFinal: medioReal, resueltoPor: nombre };
  }

  /**
   * Un delivery cuyo repartidor cobró SOLO con tarjeta/digital no trae efectivo, así que la liquidación no lo toca (SIN_EFECTIVO_PENDIENTE):
   * al resolver la alerta, Caja asienta ese cobro digital en la caja abierta (una sola vez: solo si no hay cobro vigente).
   * Si queda efectivo en el plan, el pedido sigue pendiente de liquidar (la liquidación lo cierra y no cuenta lo digital dos veces).
   */
  private async asentarCobroDigital(pedidoId: bigint, partyId: bigint) {
    const hecho = await this.prisma.$transaction(async (tx) => {
      const p = await tx.pedido.findUnique({
        where: { id: pedidoId },
        include: { planPago: true, cobros: { where: { anulado_en: null }, select: { id: true } } },
      });
      if (!p || p.modalidad !== 'DELIVERY' || p.estado !== 'ENTREGADO' || p.cobros.length > 0 || p.pago_estado === 'PAGADO') return false;
      const plan = p.planPago.length > 0 ? p.planPago.map((f) => ({ medio: String(f.medio).toUpperCase(), monto: f.monto })) : [{ medio: String(p.pago_metodo ?? '').toUpperCase(), monto: p.total }];
      const digitales = plan.filter((f) => f.medio && f.medio !== 'EFECTIVO' && f.medio !== 'MIXTO' && aCentimos(f.monto) > 0);
      if (digitales.length === 0) return false;
      const { fechaIso } = obtenerFechaHoraLima();
      const caja = await tx.caja.findUnique({ where: { fecha: new Date(`${fechaIso}T00:00:00.000Z`) } });
      const abierta = caja ? await bloquearCaja(tx, caja.id) : null;
      if (!abierta || abierta.estado !== 'ABIERTA') return false;
      await tx.cobro.create({
        data: {
          pedido_id: pedidoId,
          caja_id: abierta.id,
          total: enPesos(digitales.reduce((t, f) => t + aCentimos(f.monto), 0)),
          credito_personal: false,
          cobrado_por: partyId,
          pagos: { create: digitales.map((f) => ({ medio: f.medio, monto: enPesos(aCentimos(f.monto)), propina: 0 })) },
        },
      });
      const hayEfectivo = plan.some((f) => f.medio === 'EFECTIVO' && aCentimos(f.monto) > 0);
      if (!hayEfectivo) await tx.pedido.update({ where: { id: pedidoId }, data: { pago_estado: 'PAGADO', liquidado_en: new Date() } });
      return !hayEfectivo;
    });
    if (hecho) {
      await cerrarValidarPagoDePedido(this.prisma, pedidoId, 'Caja verificó el cobro del repartidor', this.eventosGateway);
      try {
        await this.puntosService?.acumularPorPedido(pedidoId);
      } catch {
        // los puntos no deshacen la verificación (se reintenta en el siguiente cobro)
      }
    }
  }

  /** Plan vigente del pedido (cobro, plan o medio único) con el renglón del medio declarado pasado al medio real. */
  private async planConMedioCambiado(pedidoId: bigint, de: string, a: string): Promise<PlanPagoItem[]> {
    const p = await this.prisma.pedido.findUnique({
      where: { id: pedidoId },
      include: { planPago: { orderBy: { orden: 'asc' } }, cobros: { include: { pagos: true } } },
    });
    if (!p) throw new NotFoundException({ codigo: 'PEDIDO_NO_ENCONTRADO', mensaje: 'Pedido no encontrado' });
    const cobro = cobroVigente(p.cobros);
    // El plan del pedido manda: con cobro parcial (solo la parte digital asentada) el plan sigue teniendo todos los renglones
    const base: PlanPagoItem[] =
      p.planPago.length > 0
        ? p.planPago.map((f) => ({ medio: f.medio, monto: Number(f.monto) }))
        : cobro && cobro.pagos.length > 0 && aCentimos(cobro.total) >= aCentimos(p.total)
          ? cobro.pagos.map((x) => ({ medio: x.medio, monto: enPesos(aCentimos(x.monto) + aCentimos(x.propina)) }))
          : [{ medio: String(p.pago_metodo ?? p.pago_preferido ?? de).toUpperCase(), monto: Number(p.total) + Number(p.propina ?? 0) }];
    const porMedio = new Map<string, number>();
    for (const f of base) {
      const m = f.medio === de ? a : f.medio;
      porMedio.set(m, (porMedio.get(m) ?? 0) + aCentimos(f.monto));
    }
    return [...porMedio].map(([medio, c]) => ({ medio, monto: enPesos(c) }));
  }

  /**
   * Tras el ajuste, el cobro que asentó la liquidación (solo la parte digital) puede haber quedado con el medio viejo (cobro parcial:
   * ajustar-pago no lo reasigna) o con un renglón EFECTIVO que ya entró por la liquidación. Se deja como debe ser:
   *  - medio real digital: el renglón del medio declarado pasa al medio real;
   *  - EFECTIVO: el renglón digital se quita (ese efectivo es deuda de contra entrega del repartidor, ya en liquidadoEfectivo si entregó)
   *    y, si el pedido ya se liquidó, no queda ningún renglón EFECTIVO en el cobro (contaría doble). Sin renglones → cobro anulado.
   * Solo cajas ABIERTAS: una caja cerrada no se toca (queda el ajuste posterior al cierre que registra ajustar-pago).
   */
  private async corregirCobroAsentado(tx: any, pedidoId: bigint, de: string, a: string) {
    const cobro = await tx.cobro.findFirst({ where: { pedido_id: pedidoId, anulado_en: null }, include: { pagos: true } });
    if (!cobro) return;
    const caja = await bloquearCaja(tx, cobro.caja_id);
    if (!caja || caja.estado !== 'ABIERTA') return;
    const ped = await tx.pedido.findUnique({ where: { id: pedidoId }, select: { liquidado_en: true } });
    for (const x of cobro.pagos as any[]) {
      if (x.origen === 'CULQI') continue;
      if (x.medio === de && a !== 'EFECTIVO') await tx.cobroPago.update({ where: { id: x.id }, data: { medio: a } });
      else if (x.medio === de && a === 'EFECTIVO') await tx.cobroPago.delete({ where: { id: x.id } });
    }
    // Rechazado tras liquidar: ese monto era efectivo que el repartidor nunca entregó (la liquidación no lo exigió). Vuelve a ser su deuda.
    if (a === 'EFECTIVO' && ped?.liquidado_en) {
      await tx.pedido.update({ where: { id: pedidoId }, data: { liquidado_en: null, pago_estado: 'PENDIENTE' } });
    }
    const quedan = await tx.cobroPago.findMany({ where: { cobro_id: cobro.id } });
    if (quedan.length === 0) await tx.cobro.update({ where: { id: cobro.id }, data: { anulado_en: new Date() } });
    else if (quedan.length !== (cobro.pagos as any[]).length) {
      await tx.cobro.update({ where: { id: cobro.id }, data: { total: enPesos((quedan as any[]).reduce((t, x) => t + aCentimos(x.monto), 0)) } });
    }
  }
}


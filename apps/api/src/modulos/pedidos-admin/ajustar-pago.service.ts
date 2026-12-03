import { exigirMediosActivos } from '../../comun/medios-pago-canal';
import { montoACobrar } from '../../comun/monto-a-cobrar';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { obtenerFechaHoraLima } from '../local/local.util';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { EventosGateway } from '../../comun/socket/eventos.gateway';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { UsuarioAutenticado } from '../acceso/acceso.tipos';
import { ROLES_ALCANCE_AMPLIO, esSoloMozo, esSoloReparto, rolesDelUsuario } from '../acceso/roles-usuario';
import { aCentimos, bloquearCaja, cobroVigente, enPesos } from '../caja/caja.calculo';
import { PagoPlanService, PlanPagoItem, efectivoDelPedido } from '../pedidos/pago-plan.service';
import { repartirPropina, totalCobrable } from '../propinas/propinas.util';
import { nombresDePartes } from './devolucion-pedido.util';
import { sincronizarVerificaciones } from '../caja/verificar-cobro.util';

/** Roles que solo pueden cambiar el pago de un delivery mientras Caja no lo haya tocado. */
export const ROLES_SOLO_REPARTO = ['REPARTIDOR', 'APOYO_DELIVERY'];
export const MENSAJE_COBRO_DE_CAJA = 'Este cobro ya lo registró Caja: avísale';

/**
 * Límite del repartidor (solo REPARTIDOR/APOYO_DELIVERY): no cambia el pago si ya hay un cobro vigente (lo hizo Caja, también el
 * que asienta la liquidación), si el pedido ya se liquidó o si es de un día anterior. Los pagados en línea (Culqi) siguen su propio mensaje.
 */
export function repartidorBloqueado(p: {
  cobros?: Array<{ anulado_en: Date | null; pagos?: Array<{ origen?: string | null }> }> | null;
  liquidado_en?: Date | null;
  entregado_en?: Date | null;
  /** Cuándo salió a entregar: un programado creado ayer y en camino hoy cuenta por hoy, no por su creación. */
  salio_en?: Date | null;
  creado_en?: Date | null;
}): boolean {
  const vigente = cobroVigente((p.cobros ?? []) as Array<{ anulado_en: Date | null; pagos?: Array<{ origen?: string | null }> }>);
  if ((vigente?.pagos ?? []).some((x) => x.origen === 'CULQI')) return false;
  const fecha = p.entregado_en ?? p.salio_en ?? p.creado_en;
  const diaAnterior = fecha != null && diaLima(new Date(fecha)) < obtenerFechaHoraLima().fechaIso;
  return vigente != null || p.liquidado_en != null || diaAnterior;
}

/** Día de Lima (YYYY-MM-DD) de una fecha. Lima no tiene horario de verano (UTC-5). */
const diaLima = (d: Date) => new Date(d.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);

const redondear = (n: number) => Math.round(n * 100) / 100;

const NOMBRES: Record<string, string> = { EFECTIVO: 'Efectivo', YAPE: 'Yape', PLIN: 'Plin', TARJETA: 'Tarjeta', TRANSFERENCIA: 'Transferencia' };

/** «Efectivo 21.00 + Yape 20.00» (para historial y auditoría). */
export const textoPlanPago = (plan: PlanPagoItem[]) => plan.map((f) => `${NOMBRES[f.medio] ?? f.medio} ${Number(f.monto).toFixed(2)}`).join(' + ');

/** Renglones MANUAL de un cobro desde un plan: monto = venta, propina aparte; efectivo con recibido/vuelto si hay «paga con». */
const filasCobro = (cobroId: bigint, plan: PlanPagoItem[], propinas: number[], pagaCon: number | null) =>
  plan.map((f, i) => {
    const conRecibido = f.medio === 'EFECTIVO' && pagaCon != null;
    return {
      cobro_id: cobroId,
      medio: f.medio,
      origen: 'MANUAL' as const,
      monto: new Prisma.Decimal(redondear(f.monto - propinas[i])),
      propina: new Prisma.Decimal(propinas[i]),
      recibido: conRecibido ? new Prisma.Decimal(pagaCon as number) : null,
      vuelto: conRecibido ? new Prisma.Decimal(redondear((pagaCon as number) - f.monto)) : null,
    };
  });

const mismoPlan = (a: PlanPagoItem[], b: PlanPagoItem[]) => {
  const k = (p: PlanPagoItem[]) =>
    p
      .map((f) => `${f.medio}:${redondear(Number(f.monto)).toFixed(2)}`)
      .sort()
      .join('|');
  return k(a) === k(b);
};

export interface AjustarPagoDto {
  plan?: unknown;
  pagaCon?: unknown;
  motivo?: unknown;
}

/** Delivery ya liquidado cuyo cobro (solo renglones no efectivo) lo asentó la liquidación del repartidor */
const delivery_liquidado = (p: { modalidad?: string | null; liquidado_en?: Date | null }, cobro: { pagos: { medio: string }[] }) =>
  p.modalidad === 'DELIVERY' && p.liquidado_en != null && cobro.pagos.every((x) => x.medio !== 'EFECTIVO');

/**
 * Único camino para cambiar o agregar medios de pago de un pedido NO anulado, en cualquier estado y SIN aprobación
 * ni código de supervisor (pedido del dueño: «siempre»). Lo usan Caja/Admin/Supervisor, el mozo (sus pedidos) y el
 * repartidor (los asignados a él; ver CambioCobroService.solicitar). Mantiene el total, la caja y el turno del cobro:
 *  - Cobro vigente completo de una caja ABIERTA: se reasignan sus renglones por medio (misma transacción, caja
 *    bloqueada), así el cuadre por medio y el efectivo esperado salen del plan nuevo.
 *  - Caja ya CERRADA: el cierre es inmutable, así que el cobro no se toca; el cambio queda en el pedido, en el
 *    historial y en la auditoría con `ajuste_posterior_al_cierre` (decisión abierta para el dueño).
 * No emite ni anula comprobantes, no toca stock ni puntos (dependen del total, no del medio).
 */
@Injectable()
export class AjustarPagoService {
  private readonly logger = new Logger(AjustarPagoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditoria: AuditoriaService,
    private readonly pagoPlan: PagoPlanService,
    @Optional() private readonly eventosGateway?: EventosGateway,
  ) {}

  async ajustar(idRaw: string | bigint, dto: AjustarPagoDto, usuario: UsuarioAutenticado, ip?: string, origen?: 'CAJA' | 'REPARTIDOR') {
    if (!/^\d+$/.test(String(idRaw ?? ''))) {
      throw new BadRequestException({ codigo: 'ID_INVALIDO', mensaje: 'El identificador no es válido' });
    }
    const pedidoId = BigInt(String(idRaw));
    const partyId = BigInt(usuario.partyId);
    const motivo = typeof dto?.motivo === 'string' ? dto.motivo.trim().slice(0, 120) : '';

    const previo = await this.prisma.pedido.findUnique({ where: { id: pedidoId }, select: { id: true, estado: true, repartidor_party_id: true, party_id: true, canal: true } });
    if (!previo) throw new NotFoundException({ codigo: 'PEDIDO_NO_ENCONTRADO', mensaje: 'Pedido no encontrado' });
    if (previo.estado === 'ANULADO') {
      throw new ConflictException({ codigo: 'PEDIDO_ANULADO', mensaje: 'El pedido está anulado: no tiene pago que cambiar' });
    }
    this.exigirAlcance(previo, usuario);

    const rawPlan = typeof dto?.plan === 'string' ? safeJson(dto.plan) : dto?.plan;
    if (!Array.isArray(rawPlan) || rawPlan.length === 0) {
      throw new BadRequestException({ codigo: 'PLAN_PAGO_INVALIDO', mensaje: 'Elige la forma de pago' });
    }

    const soloReparto = esSoloReparto(usuario);
    const r = await this.prisma.$transaction(async (tx) => {
      // Con cobro vigente se bloquea su caja: el cambio y el cierre no corren a la vez
      const cobroCaja = await tx.cobro.findFirst({ where: { pedido_id: pedidoId, anulado_en: null }, select: { caja_id: true } });
      const caja = cobroCaja ? await bloquearCaja(tx, cobroCaja.caja_id) : null;
      // Sin cobro previo también se bloquea la caja ABIERTA: liquidarRepartidor la bloquea antes de tocar el pedido, así el cambio
      // y la liquidación se serializan y no se cambia el medio de un pedido mientras se liquida (hallazgo H5)
      if (!cobroCaja) {
        const abierta = await tx.caja.findFirst({ where: { estado: 'ABIERTA' }, select: { id: true } });
        if (abierta) await bloquearCaja(tx, abierta.id);
      }

      const p = await tx.pedido.findUnique({
        where: { id: pedidoId },
        include: { planPago: { orderBy: { orden: 'asc' } }, cobros: { include: { pagos: true } } },
      });
      if (!p) throw new NotFoundException({ codigo: 'PEDIDO_NO_ENCONTRADO', mensaje: 'Pedido no encontrado' });
      if (p.estado === 'ANULADO') throw new ConflictException({ codigo: 'PEDIDO_ANULADO', mensaje: 'El pedido está anulado: no tiene pago que cambiar' });

      // Límite del repartidor: si Caja ya registró el cobro, el pedido está liquidado o es de un día anterior, no se cambia
      // (los renglones pagados en línea con Culqi siguen su propio mensaje, PAGO_CULQI_NO_EDITABLE, más abajo)
      if (soloReparto) {
        if (repartidorBloqueado(p)) {
          throw new ConflictException({ codigo: 'COBRO_REGISTRADO_POR_CAJA', mensaje: MENSAJE_COBRO_DE_CAJA, pedidoCodigo: p.codigo });
        }
      }

      const total = totalCobrable(p);
      const plan = this.pagoPlan.validar(rawPlan as PlanPagoItem[], total);
      if (!plan) throw new BadRequestException({ codigo: 'PLAN_PAGO_INVALIDO', mensaje: 'Elige la forma de pago' });
      const planNuevo: PlanPagoItem[] = plan.map((f) => ({ medio: f.medio, monto: f.monto }));

      const efectivo = efectivoDelPedido(planNuevo, null, total);
      let pagaCon: number | null = null;
      if (efectivo > 0 && dto?.pagaCon != null && String(dto.pagaCon).trim() !== '') {
        pagaCon = redondear(Number(dto.pagaCon));
        if (!Number.isFinite(pagaCon) || pagaCon < efectivo) {
          throw new BadRequestException({
            codigo: 'PAGA_CON_INVALIDO',
            mensaje: `Con cuánto paga debe ser al menos el efectivo a cobrar (S/ ${efectivo.toFixed(2)})`,
          });
        }
      }

      const cobro = cobroVigente(p.cobros);
      const planAntes: PlanPagoItem[] = cobro
        ? cobro.pagos.map((x) => ({ medio: x.medio, monto: redondear(Number(x.monto) + Number(x.propina)) }))
        : p.planPago.length > 0
          ? p.planPago.map((f) => ({ medio: f.medio, monto: redondear(Number(f.monto)) }))
          : [{ medio: String(p.pago_metodo ?? p.pago_preferido ?? 'EFECTIVO').toUpperCase(), monto: total }];
      // «Apagado es apagado» para pagos NUEVOS: un medio que el pedido ya tenía, o que ya tiene su comprobante, no se rechaza
      await exigirMediosActivos(
        tx,
        planNuevo.map((f) => f.medio).filter((m) => !planAntes.some((a) => a.medio === m)),
        'CAJA',
        pedidoId,
      );
      if (mismoPlan(planAntes, planNuevo) && pagaCon == null) {
        throw new BadRequestException({ codigo: 'SIN_CAMBIO', mensaje: 'La forma de pago elegida es la misma que ya tiene el pedido' });
      }

      // Renglones pagados en línea (Culqi): ese dinero ya está en la cuenta de Culqi; no se cambia de medio, no se quita ni se
      // reasigna. El plan nuevo debe traerlos intactos (mismo medio y monto); solo el resto (manuales) se puede ajustar.
      const culqiRenglones = (cobro?.pagos ?? []).filter((x) => x.origen === 'CULQI');
      const restoPlan = [...planNuevo];
      for (const c of culqiRenglones) {
        const idx = restoPlan.findIndex((f) => f.medio === c.medio && aCentimos(f.monto) === aCentimos(c.monto) + aCentimos(c.propina));
        if (idx < 0) {
          throw new ConflictException({
            codigo: 'PAGO_CULQI_NO_EDITABLE',
            mensaje: 'Este pago se hizo en línea por Culqi y no se puede cambiar. Si hay que devolverlo, usa Anular › Devolver por Culqi',
          });
        }
        restoPlan.splice(idx, 1);
      }

      // Plan del pedido (renglones solo si hay varios medios) y medio principal, igual que al cobrar o al pedir
      await tx.pedidoPagoPlan.deleteMany({ where: { pedido_id: pedidoId } });
      if (planNuevo.length > 1) await this.pagoPlan.guardar(tx, pedidoId, planNuevo);
      const pagado = p.pago_estado === 'PAGADO' || cobro != null;
      const principal = planNuevo.length > 1 ? this.pagoPlan.pagoPrincipal(planNuevo) : planNuevo[0].medio;
      await tx.pedido.update({
        where: { id: pedidoId },
        data: {
          pago_metodo: pagado && planNuevo.length > 1 ? 'MIXTO' : principal,
          pago_preferido: principal,
          paga_con: efectivo > 0 ? pagaCon : null,
          // Cobro por mozo aún sin cobrar: Caja ve el medio nuevo
          ...(p.cobro_mozo_en && !pagado
            ? { cobro_mozo_medio: planNuevo.map((f) => f.medio).join('+'), cobro_mozo_recibido: efectivo > 0 ? pagaCon : null }
            : {}),
        },
      });

      // Crédito del personal: el dinero real que paga el trabajador debe entrar al cierre UNA sola vez, por `cobro_pago`
      // (o, si el pedido ya tenía su cobro, por ese cobro). Nunca por cobro y movimiento a la vez.
      const avisos: string[] = [];
      const notasHistorial: string[] = [];
      let creditoSaldado = false;
      const medioConsumo = planNuevo.length > 1 ? 'MIXTO' : planNuevo[0].medio;
      const consumo = await tx.consumoPersonal.findUnique({
        where: { pedido_id: pedidoId },
        select: { id: true, monto: true, pagado_en: true, pago_modo: true, movimiento_caja_id: true },
      });
      // Descontado por planilla: no hubo dinero en caja que cambiar de medio
      // Crédito + delivery (monto_credito > 0): el consumo sigue pendiente (solo el envío se cobra en caja); no se salda ni se crea cobro
      const creditoConEnvio = Number(p.monto_credito ?? 0) > 0;
      const consumoDeCaja = consumo != null && !creditoConEnvio && !(consumo.pagado_en && consumo.pago_modo === 'PLANILLA');
      let cobroCreado = false;
      let cobroCreadoId: bigint | null = null;
      let movAnuladoId: bigint | null = null;
      if (consumo && consumoDeCaja && !cobro) {
        const cajaAbierta0 = await tx.caja.findFirst({ where: { estado: 'ABIERTA' }, select: { id: true } });
        // Tras el bloqueo se revalida: el cierre pudo ganar la carrera
        const cajaAbierta = cajaAbierta0 ? await bloquearCaja(tx, cajaAbierta0.id) : null;
        const abierta = cajaAbierta != null && cajaAbierta.estado === 'ABIERTA';
        const movPrevio = consumo.movimiento_caja_id
          ? await tx.movimientoCaja.findUnique({ where: { id: consumo.movimiento_caja_id }, select: { monto: true, anulado_en: true, caja: { select: { estado: true } } } })
          : null;
        const ingresoEnCajaCerrada = movPrevio != null && !movPrevio.anulado_en && movPrevio.caja?.estado !== 'ABIERTA';
        if (!abierta && efectivo > 0 && !ingresoEnCajaCerrada) {
          throw new ConflictException({ codigo: 'CAJA_CERRADA', mensaje: 'Abre la caja para registrar el cobro' });
        }
        if (!abierta || ingresoEnCajaCerrada) {
          // Sin caja abierta (solo digital) o dinero ya contado en una caja cerrada: no se crea cobro; queda aviso y nota
          const nota = ingresoEnCajaCerrada ? 'el dinero del crédito ya se contó en una caja cerrada: no se creó cobro' : 'sin caja abierta: el cambio no entró al cierre';
          avisos.push(ingresoEnCajaCerrada ? 'El pago del crédito ya estaba en una caja cerrada: el cierre no cambia' : 'No hay caja abierta: el cambio no entró al cierre');
          notasHistorial.push(nota);
          if (abierta && ingresoEnCajaCerrada) {
            await tx.movimientoCaja.create({
              data: { caja_id: cajaAbierta!.id, tipo: 'INFORMATIVO', monto: movPrevio!.monto, motivo: `Informativo: cambio de método de pago ${p.codigo} (crédito pagado en caja cerrada) → ${textoPlanPago(planNuevo)}`.slice(0, 250) },
            });
          }
        } else {
        const nuevo = await tx.cobro.create({
          data: { pedido_id: pedidoId, caja_id: cajaAbierta!.id, total: new Prisma.Decimal(montoACobrar(p)), credito_personal: false, cobrado_por: partyId },
          select: { id: true },
        });
        const propinas = repartirPropina(planNuevo.map((f) => ({ monto: f.monto })), Number(p.propina ?? 0));
        await tx.cobroPago.createMany({ data: filasCobro(nuevo.id, planNuevo, propinas, pagaCon) });
        cobroCreado = true;
        cobroCreadoId = nuevo.id;
        // El efectivo que ya entró como INGRESO (Pagar ahora / v0.4.332 / Pagar consumos) ahora lo lleva el cobro
        if (consumo.movimiento_caja_id) {
          const mov = await tx.movimientoCaja.findUnique({
            where: { id: consumo.movimiento_caja_id },
            select: { monto: true, anulado_en: true, caja: { select: { estado: true } } },
          });
          if (mov && !mov.anulado_en) {
            const compartido = (await tx.consumoPersonal.count({ where: { movimiento_caja_id: consumo.movimiento_caja_id, id: { not: consumo.id } } })) > 0;
            if (!compartido && mov.caja?.estado === 'ABIERTA') {
              movAnuladoId = consumo.movimiento_caja_id;
              await tx.movimientoCaja.update({
                where: { id: consumo.movimiento_caja_id },
                data: { anulado_en: new Date(), motivo_anulacion: `El cobro del pedido ${p.codigo} lleva este dinero (cambio de método de pago)`.slice(0, 250) },
              });
            } else {
              // Ingreso compartido con otros consumos o de una caja ya cerrada: no se toca; se compensa en la caja abierta
              await tx.movimientoCaja.create({
                data: {
                  caja_id: cajaAbierta!.id,
                  tipo: 'EGRESO',
                  monto: compartido ? consumo.monto : mov.monto,
                  motivo: `Ajuste: el cobro del pedido ${p.codigo} lleva el efectivo del crédito del personal ya ingresado`.slice(0, 250),
                },
              });
              avisos.push('El efectivo del crédito del personal ya había entrado a caja como ingreso: se compensó con un egreso de ajuste para no contarlo dos veces');
              // Ya compensado: se suelta el vínculo para que un nuevo cambio no vuelva a compensar
              await tx.consumoPersonal.update({ where: { id: consumo.id }, data: { movimiento_caja_id: null } });
            }
          }
        }
        }
      }
      if (consumo && consumoDeCaja) {
        await tx.consumoPersonal.update({
          where: { id: consumo.id },
          data: consumo.pagado_en
            ? { pago_medio: medioConsumo }
            : { pagado_en: new Date(), pagado_por: partyId, pago_modo: 'CAJA', pago_medio: medioConsumo, pago_motivo: 'Pagó al cambiar el método de pago' },
        });
        creditoSaldado = !consumo.pagado_en;
      }

      // Cobro vigente completo en caja abierta: sus renglones pasan al plan nuevo (mismo cobro, caja y turno)
      let cobroActualizado = cobroCreado;
      let cierre = false;
      if (cobro) {
        if (caja && caja.estado !== 'ABIERTA') {
          cierre = true;
          // Caja cerrada: el cobro no se toca y NO se crea ingreso ni egreso (ese efectivo ya se contó en su cierre y no entra ni
          // sale del cajón de hoy). Solo queda rastro: INFORMATIVO en la caja de hoy (si está abierta), aviso y nota de historial.
          const nuevoEf = aCentimos(efectivo);
          const viejoEf = cobro.pagos.filter((x) => x.medio === 'EFECTIVO').reduce((t, x) => t + aCentimos(x.monto) + aCentimos(x.propina), 0);
          const digitalNuevo = planNuevo.filter((f) => f.medio !== 'EFECTIVO').reduce((t, f) => t + aCentimos(f.monto), 0);
          const dif = nuevoEf - viejoEf;
          avisos.push('El cierre de esa caja no cambia; si hace falta corregirlo, el administrador debe anular el cobro y volver a cobrar');
          notasHistorial.push('el cierre de esa caja no cambia; si hace falta corregirlo, el administrador debe anular el cobro y volver a cobrar');
          if (dif !== 0 || !mismoPlan(planAntes, planNuevo)) {
            const { fechaIso } = obtenerFechaHoraLima();
            const hoy = await tx.caja.findUnique({ where: { fecha: new Date(`${fechaIso}T00:00:00.000Z`) } });
            const hoyAbierta = hoy ? await bloquearCaja(tx, hoy.id) : null;
            const fechaCaja = caja.fecha instanceof Date ? caja.fecha.toISOString().slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '';
            if (hoyAbierta && hoyAbierta.estado === 'ABIERTA') {
              const efTxt = dif !== 0 ? `efectivo ${dif > 0 ? '+' : '-'}S/ ${(Math.abs(dif) / 100).toFixed(2)} en esa caja (no se compensa: ya se contó en su cierre)` : 'sin cambio en el efectivo';
              await tx.movimientoCaja.create({
                data: {
                  caja_id: hoyAbierta.id,
                  tipo: 'INFORMATIVO',
                  monto: new Prisma.Decimal((dif !== 0 ? Math.abs(dif) : digitalNuevo) / 100),
                  motivo: `Informativo: cambio de método de pago ${p.codigo} (caja del ${fechaCaja} ya cerrada): ${textoPlanPago(planAntes)} → ${textoPlanPago(planNuevo)}; ${efTxt}`.slice(0, 250),
                },
              });
            }
          }
        } else if (delivery_liquidado(p, cobro)) {
          // Cobro que asentó la liquidación del repartidor (solo la parte digital): sigue al plan nuevo; lo que pase a efectivo vuelve a ser su deuda
          const digitalesNuevos = restoPlan.filter((f) => f.medio !== 'EFECTIVO' && aCentimos(f.monto) > 0);
          await tx.cobroPago.deleteMany({ where: { cobro_id: cobro.id, origen: 'MANUAL' } });
          if (digitalesNuevos.length === 0) await tx.cobro.update({ where: { id: cobro.id }, data: { anulado_en: new Date() } });
          else {
            await tx.cobroPago.createMany({ data: filasCobro(cobro.id, digitalesNuevos, digitalesNuevos.map(() => 0), pagaCon) });
            await tx.cobro.update({ where: { id: cobro.id }, data: { total: enPesos(digitalesNuevos.reduce((t, f) => t + aCentimos(f.monto), 0)) } });
          }
          if (restoPlan.some((f) => f.medio === 'EFECTIVO' && aCentimos(f.monto) > 0)) {
            await tx.pedido.updateMany({ where: { id: pedidoId, liquidado_en: { not: null } }, data: { liquidado_en: null, pago_estado: 'PENDIENTE' } });
          }
          cobroActualizado = true;
        } else if (aCentimos(cobro.total) >= aCentimos(montoACobrar(p))) {
          // Los renglones CULQI quedan intactos (con su origen); solo se recrean los manuales, con la propina que les queda
          const propinaCulqiC = culqiRenglones.reduce((t, x) => t + aCentimos(x.propina), 0);
          const propinaResto = Math.max(0, (Math.round(Number(p.propina ?? 0) * 100) - propinaCulqiC) / 100);
          const propinas = repartirPropina(restoPlan.map((f) => ({ monto: f.monto })), propinaResto);
          await tx.cobroPago.deleteMany({ where: { cobro_id: cobro.id, origen: 'MANUAL' } });
          await tx.cobroPago.createMany({ data: filasCobro(cobro.id, restoPlan, propinas, pagaCon) });
          cobroActualizado = true;
        } else {
          // Cobro parcial (solo cubre una parte del pedido): no se reasigna; antes se omitía en silencio
          avisos.push('El cobro registrado cubre solo una parte del pedido: no se reasignó. El cambio quedó en el pedido y en el historial');
          notasHistorial.push('cobro parcial: no se actualizó el cobro');
        }
      }

      // Alerta «VERIFICAR COBRO» (solo delivery): lo que cambia el repartidor se marca si es tarjeta o digital sin captura legible;
      // un cambio de Caja/Admin manda y solo cierra las alertas que ya no aplican
      if (p.modalidad === 'DELIVERY') {
        await sincronizarVerificaciones(tx, {
          pedidoId,
          modalidad: p.modalidad,
          plan: planNuevo,
          repartidorPartyId: p.repartidor_party_id,
          soloCerrar: !soloReparto && origen !== 'REPARTIDOR',
        });
      }

      const comprobanteEmitido = cobro != null && (await tx.comprobante.count({ where: { pedido_id: pedidoId, anulado_en: null } })) > 0;
      const nombre = (await nombresDePartes(this.prisma, [partyId])).get(String(partyId)) ?? null;
      const desde = origen ?? (soloReparto ? 'REPARTIDOR' : 'CAJA');
      await tx.pedidoEstadoHistorial.create({
        data: {
          pedido_id: pedidoId,
          estado_anterior: p.estado,
          estado_nuevo: p.estado,
          motivo: `Pago modificado${desde === 'REPARTIDOR' ? ' por el repartidor' : ''}: ${textoPlanPago(planAntes)} → ${textoPlanPago(planNuevo)}${cierre ? ' (ajuste posterior al cierre)' : ''}${creditoSaldado ? ' (crédito del personal saldado)' : ''}${notasHistorial.map((n) => ` (${n})`).join('')}${motivo ? ` · ${motivo}` : ''}`,
          por_party_id: partyId,
        },
      });
      return { cobroCreadoId, movAnuladoId, p, planAntes, planNuevo, cobroActualizado, cierre, avisos, comprobanteEmitido, nombre, desde, creditoSaldado };
    }).catch(async (e: any) => {
      // Cambio bloqueado por el límite del repartidor: queda el aviso para Caja (VERIFICAR COBRO) y el 409
      if (e instanceof ConflictException && e.getResponse && (e.getResponse() as any)?.codigo === 'COBRO_REGISTRADO_POR_CAJA') {
        await this.avisarCajaBloqueo(pedidoId, String((e.getResponse() as any).pedidoCodigo ?? ''), usuario, rawPlan, ip);
        throw new ConflictException({ codigo: 'COBRO_REGISTRADO_POR_CAJA', mensaje: MENSAJE_COBRO_DE_CAJA });
      }
      throw e;
    });

    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'pedidos',
      accion: 'CAMBIO_PAGO',
      resultado: 'OK',
      entidad: 'pedido',
      entidadId: pedidoId,
      motivo: motivo || undefined,
      antes: { plan: textoPlanPago(r.planAntes) },
      despues: {
        plan: textoPlanPago(r.planNuevo),
        estado_pedido: r.p.estado,
        pago_estado: r.p.pago_estado,
        rol: usuario.rol,
        origen: r.desde,
        cobro_actualizado: r.cobroActualizado,
        cobro_creado_id: r.cobroCreadoId ? String(r.cobroCreadoId) : null,
        ingreso_anulado_id: r.movAnuladoId ? String(r.movAnuladoId) : null,
        ajuste_posterior_al_cierre: r.cierre,
        comprobante_conserva_medio: r.comprobanteEmitido,
      },
      partyId,
      ip,
    });

    this.eventosGateway?.emitirAdmin('pedido:pago', { id: r.p.id.toString(), codigo: r.p.codigo, pago_estado: r.p.pago_estado, cambio: 'pago_ajustado' });
    if (r.desde === 'REPARTIDOR') {
      this.eventosGateway?.emitirAdmin('cambio-cobro:solicitud', {
        pedidoId: String(pedidoId),
        codigo: r.p.codigo,
        estado: 'APROBADA',
        repartidorPartyId: String(partyId),
      });
    }

    return {
      ok: true,
      mensaje: 'Pago actualizado',
      pedidoId: String(pedidoId),
      antes: r.planAntes,
      ahora: r.planNuevo,
      modificadoPor: r.nombre,
      cobroActualizado: r.cobroActualizado,
      ajustePosteriorAlCierre: r.cierre,
      avisos: [
        ...r.avisos,
        ...(r.comprobanteEmitido ? ['El comprobante ya emitido conserva el medio original'] : []),
        ...(r.cierre ? ['Este pedido es de un día cerrado: el cambio queda como ajuste, el cierre no se modifica'] : []),
      ],
    };
  }

  /** El repartidor quiso cambiar un cobro que ya registró Caja: aviso para Caja (notificación) y rastro en la auditoría. */
  private async avisarCajaBloqueo(pedidoId: bigint, codigo: string, usuario: UsuarioAutenticado, rawPlan: unknown, ip?: string) {
    const nombre = (await nombresDePartes(this.prisma, [BigInt(usuario.partyId)]).catch(() => new Map<string, string>())).get(String(usuario.partyId)) ?? 'El repartidor';
    const pedido = Array.isArray(rawPlan) ? (rawPlan as PlanPagoItem[]).map((f) => `${NOMBRES[f.medio] ?? f.medio} ${Number(f.monto).toFixed(2)}`).join(' + ') : '';
    try {
      const notif = await this.prisma.notificacion.create({
        data: {
          tipo: 'VERIFICAR_COBRO',
          rol_destino: 'CAJERO',
          titulo: `VERIFICAR COBRO ${codigo}: ${nombre} quiso cambiar un cobro que ya registró Caja`,
          mensaje: pedido ? `Pidió: ${pedido}` : null,
          enlace: '/admin/caja',
        },
      });
      this.eventosGateway?.emitirAdmin('notificaciones:nueva', { id: notif.id.toString(), titulo: 'VERIFICAR COBRO' });
    } catch (err) {
      this.logger.error(`Aviso de cambio bloqueado no registrado: ${(err as Error).message}`);
    }
    await this.auditoria.registrar({
      categoria: 'CAMBIO',
      modulo: 'pedidos',
      accion: 'CAMBIO_PAGO_BLOQUEADO',
      resultado: 'RECHAZADO',
      entidad: 'pedido',
      entidadId: pedidoId,
      motivo: MENSAJE_COBRO_DE_CAJA,
      partyId: BigInt(usuario.partyId),
      ip,
    });
  }

  /** Caja, Admin y Supervisor: cualquier pedido. Repartidor: asignado a él. Mozo: los que él tomó. */
  private exigirAlcance(p: { repartidor_party_id: bigint | null; party_id: bigint | null; canal: string }, usuario: UsuarioAutenticado) {
    if (rolesDelUsuario(usuario).some((r) => (ROLES_ALCANCE_AMPLIO as readonly string[]).includes(r))) return;
    const yo = BigInt(usuario.partyId);
    if (p.repartidor_party_id != null && BigInt(p.repartidor_party_id) === yo) return;
    if (esSoloMozo(usuario) && p.canal === 'MOZO' && p.party_id != null && BigInt(p.party_id) === yo) return;
    throw new ForbiddenException({ codigo: 'PEDIDO_AJENO', mensaje: 'Este pedido no es tuyo: no puedes cambiar su pago' });
  }
}

function safeJson(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}

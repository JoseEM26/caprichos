import { montoACobrar } from '../../../comun/monto-a-cobrar';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../comun/prisma/prisma.service';
import { enmascararTelefono, telefonoEnviable } from '../utilidades/enmascarar.util';
import { CargaSaliente, OutboxWhatsappService } from './outbox-whatsapp.service';
import { EtapaAvisoReparto, ResumenRecibido, TEXTOS_REPARTO, PayloadAvisoReparto, conBienvenidaPuntos, conPagoConfirmado, conPlantillaUbicacion, conPuntosEntregado } from '../conversacion/textos-reparto';
import { partyClienteDelPedido } from '../../clientes/cliente-del-pedido';
import { urlPublicaCarta } from './carrusel.util';
import { parametroActivoConDefecto, whatsappSimulado } from '../utilidades/modo-whatsapp.util';
import { anotarPagoEnFlujo } from './pago-para-persona.util';
import { calcularEtaEntrega, formatearEta, leerConfigEta } from '../../repartos/eta-entrega';
import { montoDigitalDePlan } from '../../pedidos/pago-plan.service';
import { mediosPagoPublicos } from '../../local/local.service';
import { detalleDatosPago } from '../conversacion/flujos/pago/textos-pago';
import { extraerOpciones } from '../../comprobantes/comprobantes.util';
import { enlaceSeguimientoCarta } from '../../pedidos/seguimiento.tokens';
import { listoParaPreparar } from '../../pedidos/preparar-al-confirmar';

/**
 * Número de etapa en `mensaje_reparto` (PK pedido_id + numero = idempotencia por pedido y etapa)
 * y el parámetro de activación que la habilita.
 */
export const ETAPAS_AVISO: Record<
  EtapaAvisoReparto,
  { numero: number; parametro: string; cualquierModalidad?: boolean }
> = {
  // Un repartidor tomó el pedido (o caja lo reasignó). Activo por defecto aunque el parámetro no exista.
  ASIGNADO: { numero: 15, parametro: 'whatsapp_aviso_asignado_activo' },
  SALIDA: { numero: 1, parametro: 'whatsapp_aviso_salida_activo' },
  LLEGADA: { numero: 2, parametro: 'whatsapp_aviso_llegada_activo' },
  INSISTENCIA: { numero: 3, parametro: 'whatsapp_aviso_llegada_activo' },
  ESPERA_AGOTADA: { numero: 4, parametro: 'whatsapp_aviso_espera_activo' },
  RETIRO: { numero: 5, parametro: 'whatsapp_aviso_espera_activo' },
  ACEPTADO: { numero: 6, parametro: 'whatsapp_aviso_pago_confirmado_activo', cualquierModalidad: true },
  LISTO: { numero: 7, parametro: 'whatsapp_aviso_listo_activo' },
  ENTREGADO: { numero: 8, parametro: 'whatsapp_aviso_entregado_activo', cualquierModalidad: true },
  // Pedido de la carta virtual recién creado: vale para cualquier modalidad
  RECIBIDO: { numero: 9, parametro: 'whatsapp_aviso_recibido_activo', cualquierModalidad: true },
  // Reprogramación tras el retiro: el reenvío y los cierres comparten la activación de espera/retiro
  REENVIADO: { numero: 10, parametro: 'whatsapp_aviso_espera_activo' },
  REPROG_RECIBIDA: { numero: 11, parametro: 'whatsapp_aviso_espera_activo' },
  REPROG_CANCELADA: { numero: 12, parametro: 'whatsapp_aviso_espera_activo' },
  REPROG_SIN_RESPUESTA: { numero: 13, parametro: 'whatsapp_aviso_espera_activo' },
  // Recordatorio del voucher de un pedido digital de la carta que aún no lo envió (una vez por pedido)
  // Recojo / para llevar listo (Despacho): comparte el parámetro del aviso de recojo. Usa el numero 7 del LISTO:
  // un pedido es delivery o recojo, así no hace falta ampliar el CHECK de mensaje_reparto con una migración.
  LISTO_RECOJO: { numero: 7, parametro: 'whatsapp_aviso_recojo_activo', cualquierModalidad: true },
  VOUCHER_RECORDATORIO: { numero: 14, parametro: 'whatsapp_aviso_voucher_recordatorio_activo', cualquierModalidad: true },
};

type ExtraPuntos =
  | { tipo: 'BIENVENIDA'; enlace: string }
  | { tipo: 'PUNTOS'; ganados: number; total: number };

/** Medios digitales que llevan voucher y pasan la conversación a una persona. Nombre que se lee al cliente. */
const MEDIOS_DIGITALES: Record<string, string> = {
  YAPE: 'Yape',
  PLIN: 'Plin',
  TRANSFERENCIA: 'transferencia',
};

/**
 * Etapas del intento de entrega: al retirar la movilidad se borran para que el nuevo intento avise otra vez.
 * La 5 (pregunta RETIRO) guarda la respuesta del cliente; la 10 (REENVIADO) es el aviso de reenvío.
 */
export const NUMEROS_INTENTO = [1, 2, 3, 4, 5, 10, 15];

export const esParametroActivo = (valor: unknown) =>
  valor === true || String(valor).toLowerCase() === 'si';

export interface ResultadoAviso {
  /** ENCOLADO: queda en el outbox y sale al enviarse el lote (o al reintentarse). */
  estado: 'ENCOLADO' | 'FALLIDO' | 'OMITIDO' | 'YA_ENVIADO';
  motivo?: string;
}

export interface DatosAviso {
  /** INSISTENCIA: minutos esperando en la puerta. */
  minutos?: number;
  /** RETIRO: recargo de reprogramación en soles (el mismo que se cobra al reenviar). */
  recargo?: number;
  /** RETIRO: modo del recargo, solo para explicar al cliente que es el costo del delivery. */
  recargoModo?: 'IGUAL_ENVIO' | 'FIJO' | 'SIN_COSTO';
  /** ASIGNADO: nombre de pila del repartidor (se lee del pedido al avisar). */
  repartidorNombre?: string;
  /** SALIDA: rango del tiempo estimado («25 a 30»), calculado al avisar. */
  tiempoTexto?: string | null;
  /** RECIBIDO: enlace de seguimiento del pedido (null si no hay origen público configurado). */
  enlaceSeguimiento?: string | null;
  /** RECIBIDO efectivo: usar la plantilla con enlace (solo si Meta ya la aprobó y el parámetro está en «Sí»). */
  plantillaSeguimiento?: boolean;
  /** RECIBIDO delivery sin ubicación: usar las plantillas que piden la ubicación (parámetro whatsapp_plantilla_delivery_ubicacion_activa). */
  plantillaUbicacion?: boolean;
  /** ACEPTADO de un pedido que no es delivery: «recibimos tu pago» (plantilla caprichos_pago_confirmado). */
  pagoConfirmado?: boolean | 'SIMPLE';
  /** RECIBIDO: productos, total, medio y estado del envío (se arma al avisar). */
  resumen?: ResumenRecibido | null;
  /** RECIBIDO con pago digital: bloque «número, titular y monto» (se arma al avisar). */
  datosPago?: string | null;
  /** RECIBIDO de un pedido ya pagado: lleva también «pago confirmado» y el aviso ACEPTADO (6) ya no sale aparte. */
  pagoYaConfirmado?: boolean;
}

/**
 * Único punto que envía avisos al cliente en cada etapa de un pedido delivery.
 * Idempotente: el registro en mensaje_reparto (pedido_id, numero) se inserta antes de enviar;
 * si ya existe, no se vuelve a enviar. Nunca lanza error: un aviso fallido no debe frenar el reparto.
 */
@Injectable()
export class AvisosPedidoService {
  private readonly logger = new Logger(AvisosPedidoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxWhatsappService,
  ) {}

  /**
   * Encola el aviso de una etapa del reparto. Sin `tx` abre su propia transacción y despierta el envío
   * al confirmarla. Con `tx` (el emisor ya tiene una transacción de cambio de estado) el encolado va en
   * esa misma transacción y el emisor debe llamar a `outbox.despertar()` después del commit.
   */
  async avisar(
    pedidoId: bigint | string | number,
    etapa: EtapaAvisoReparto,
    datos: DatosAviso = {},
    tx?: Prisma.TransactionClient,
  ): Promise<ResultadoAviso> {
    try {
      const res = await this.avisarSinProteger(BigInt(pedidoId), etapa, datos, tx);
      // Registro para soporte: por qué un aviso no salió (sin teléfono, apagado, sin repartidor...), sin datos personales
      if (res.estado === 'OMITIDO' && res.motivo !== 'NO_ES_DELIVERY') {
        this.logger.warn(JSON.stringify({ evento: 'aviso_pedido_omitido', pedidoId: String(pedidoId), etapa, motivo: res.motivo }));
      }
      return res;
    } catch (err: any) {
      this.logger.error(`Aviso ${etapa} del pedido ${pedidoId} falló: ${err?.message}`, err?.stack);
      // Dentro de una transacción ajena el error debe propagarse para que esa transacción se deshaga
      if (tx) throw err;
      return { estado: 'FALLIDO', motivo: err?.message };
    }
  }

  /**
   * Tras confirmar un pago: si el pedido ya está LISTO y su aviso de listo se quedó esperando el pago, lo encola ahora.
   * Idempotente por la fila (pedido, etapa): si el aviso ya salió, no hace nada. Solo mira el pedido LISTO; los demás
   * estados (cocina, en camino, entregado) no reciben un «listo» atrasado.
   */
  async avisarListoSiPagado(pedidoId: bigint | string | number): Promise<void> {
    const pedido = await this.prisma.pedido.findUnique({
      where: { id: BigInt(pedidoId) },
      select: { estado: true, modalidad: true, pago_estado: true, pago_coordinado_en: true },
    });
    if (!pedido || String(pedido.estado).toUpperCase() !== 'LISTO' || !listoParaPreparar(pedido)) return;
    // Mismo criterio que despachar (comandas): delivery → LISTO; recojo → LISTO_RECOJO; mesa avisa al mozo, no por WhatsApp
    const etapa: EtapaAvisoReparto | null = pedido.modalidad === 'DELIVERY' ? 'LISTO' : pedido.modalidad !== 'MESA' ? 'LISTO_RECOJO' : null;
    if (!etapa) return;
    await this.avisar(pedidoId, etapa);
    this.despertar();
  }

  /** Despierta el envío del outbox después de un commit que encoló avisos con `tx`. */
  despertar(): void {
    this.outbox.despertar();
  }

  private async avisarSinProteger(
    pedidoId: bigint,
    etapa: EtapaAvisoReparto,
    datosEntrada: DatosAviso,
    tx?: Prisma.TransactionClient,
  ): Promise<ResultadoAviso> {
    let datos = datosEntrada;
    const cfg = ETAPAS_AVISO[etapa];
    // Con `tx` las lecturas van en la misma transacción: el pedido puede estar recién creado y sin commit
    const db = tx ?? this.prisma;

    const pedido = await db.pedido.findUnique({
      where: { id: pedidoId },
      select: {
        id: true,
        codigo: true,
        cliente_nombre: true,
        cliente_telefono: true,
        modalidad: true,
        total: true,
        monto_credito: true,
        pago_metodo: true,
        pago_preferido: true,
        pago_estado: true,
        canal: true,
        party_id: true,
        cliente_party_id: true,
        puntos_ganados: true,
        repartidor_party_id: true,
        es_personal: true,
        estado: true,
        pago_coordinado_en: true,
      },
    });
    if (!pedido) return { estado: 'OMITIDO', motivo: 'PEDIDO_NO_ENCONTRADO' };
    // Pago en línea aún sin pagar: no se dice «recibimos tu pedido» (si no paga, se anula). Sale al aprobarse el pago.
    if (etapa === 'RECIBIDO' && (pedido as any).pago_estado === 'PENDIENTE_ONLINE') return { estado: 'OMITIDO', motivo: 'ESPERA_PAGO_EN_LINEA' };
    // Pedido del bot o de WhatsApp: el bot ya confirmó el pedido en la conversación, no se manda un «recibido» extra
    if (etapa === 'RECIBIDO' && (pedido.canal === 'BOT' || pedido.canal === 'WHATSAPP')) return { estado: 'OMITIDO', motivo: 'LO_CONFIRMA_EL_BOT' };
    // El pedido del personal nunca se avisa
    if (pedido.es_personal) return { estado: 'OMITIDO', motivo: 'PEDIDO_PERSONAL' };
    // «Comer en el local»: se le llama en voz alta por su nombre, nunca se avisa por WhatsApp que está listo
    if (pedido.modalidad === 'COMER_LOCAL' && etapa === 'LISTO_RECOJO') return { estado: 'OMITIDO', motivo: 'COMER_EN_LOCAL' };
    if (pedido.modalidad !== 'DELIVERY' && !cfg.cualquierModalidad) return { estado: 'OMITIDO', motivo: 'NO_ES_DELIVERY' };
    // «Listo» solo con el pago confirmado (PAGADO o COORDINADO; mesa y pago contra entrega cuentan). Si no, el pedido
    // sí pasa a LISTO pero el aviso queda para cuando se confirme el pago (avisarListoSiPagado).
    if ((etapa === 'LISTO' || etapa === 'LISTO_RECOJO') && !listoParaPreparar(pedido)) return { estado: 'OMITIDO', motivo: 'ESPERA_PAGO' };

    // SALIDA: el tiempo prometido se calcula y guarda (eta_min/eta_max) aunque el aviso esté apagado
    // o el cliente no tenga teléfono: el seguimiento cuenta desde ese rango. Un fallo no frena el aviso.
    if (etapa === 'SALIDA') {
      datos = { ...datos, tiempoTexto: await this.tiempoEstimadoSalida(db, pedidoId).catch((err: any) => {
        // Un fallo del cálculo no frena el aviso: sale el respaldo tiempo_prometido_min
        this.logger.warn(`Tiempo estimado del pedido ${pedidoId} no calculado: ${err?.message}`);
        return null;
      }) };
    }

    const telefono = telefonoEnviable(pedido.cliente_telefono);
    if (!telefono) return { estado: 'OMITIDO', motivo: 'SIN_TELEFONO' };

    // Ampliación a todos los pedidos (Caja, mozo, bot, recojo, mesa): interruptor general, encendido por defecto.
    // No rige para lo que ya salía: RECIBIDO de la carta y los avisos del delivery de la carta.
    const ampliado =
      (etapa === 'RECIBIDO' || etapa === 'ACEPTADO' || etapa === 'ENTREGADO') &&
      !(pedido.canal === 'CARTA' && (etapa === 'RECIBIDO' || pedido.modalidad === 'DELIVERY'));
    if (ampliado) {
      const todos = await db.parametro.findUnique({ where: { clave: 'whatsapp_aviso_todos_pedidos_activo' } });
      if (!parametroActivoConDefecto(todos?.valor, true)) return { estado: 'OMITIDO', motivo: 'DESACTIVADO' };
    }
    const flag = await db.parametro.findUnique({ where: { clave: cfg.parametro } });
    // ASIGNADO viene encendido si el parámetro aún no existe; el resto exige «Sí» explícito
    if (!parametroActivoConDefecto(flag?.valor, etapa === 'ASIGNADO')) return { estado: 'OMITIDO', motivo: 'DESACTIVADO' };
    if (etapa === 'ASIGNADO') {
      if (!pedido.repartidor_party_id) return { estado: 'OMITIDO', motivo: 'SIN_REPARTIDOR' };
      const persona = await db.person.findUnique({ where: { party_id: pedido.repartidor_party_id }, select: { nombres: true } });
      datos = { ...datos, repartidorNombre: (persona?.nombres ?? '').trim().split(/\s+/)[0] || 'nuestro repartidor' };
    }

    if (etapa === 'ACEPTADO' && pedido.modalidad !== 'DELIVERY') datos = { ...datos, pagoConfirmado: pedido.modalidad === 'MESA' || pedido.estado === 'ENTREGADO' ? 'SIMPLE' : true };
    const nombre = pedido.cliente_nombre || 'Cliente';
    const medio = etapa === 'RECIBIDO' ? MEDIOS_DIGITALES[String(pedido.pago_preferido || pedido.pago_metodo || '').toUpperCase()] ?? null : null;
    if (etapa === 'RECIBIDO') {
      // Enlace de seguimiento en el aviso de pedido recibido; la plantilla nueva solo si Meta ya la aprobó
      const flagPlantilla = await db.parametro.findUnique({ where: { clave: 'whatsapp_plantilla_recibido_seguimiento_activa' } });
      datos = {
        ...datos,
        enlaceSeguimiento: this.enlaceSeguimiento(pedidoId, pedido.codigo),
        plantillaSeguimiento: esParametroActivo(flagPlantilla?.valor),
        plantillaUbicacion: esParametroActivo((await db.parametro.findUnique({ where: { clave: 'whatsapp_plantilla_delivery_ubicacion_activa' } }))?.valor),
        resumen: await this.resumenRecibido(db, pedidoId),
        datosPago: medio ? await this.bloqueDatosPago(db, pedidoId, pedido) : null,
      };
      // Ya pagado y sin delivery: «recibido» y «pago confirmado» salen juntos (el ACEPTADO sencillo se da por enviado)
      if (String(datos.resumen?.pagoEstado ?? '').toUpperCase() === 'PAGADO' && (await this.pagoConfirmadoSeAvisaria(db, pedido))) {
        datos = { ...datos, pagoYaConfirmado: true };
      }
    }
    // ACEPTADO de pago confirmado cuando «recibido» sigue en la cola sin salir: se suma a ese mensaje, no sale otro
    if (etapa === 'ACEPTADO' && pedido.modalidad !== 'DELIVERY' && (await this.sumarPagoAlRecibidoPendiente(db, pedidoId))) {
      return { estado: 'YA_ENVIADO', motivo: 'COMBINADO_CON_RECIBIDO' };
    }
    // Línea de puntos (bienvenida o puntos ganados): se decide aquí y el marcador «una sola vez» se escribe en encolar
    const extraPuntos = await this.extraPuntos(db, etapa, pedido);

    // Idempotencia: la fila (pedido, etapa) se crea una sola vez; si ya existe, el aviso ya se encoló
    const encolar = async (t: Prisma.TransactionClient): Promise<boolean> => {
      const previa = await t.mensajeReparto.findUnique({
        where: { pedido_id_numero: { pedido_id: pedidoId, numero: cfg.numero } },
        select: { numero: true },
      });
      if (previa) return false;
      let extra = extraPuntos;
      if (extra?.tipo === 'BIENVENIDA') {
        // Una sola bienvenida por celular: si otra transacción ya la marcó, este aviso sale sin la línea
        const marca = await t.avisoClienteUnico.createMany({ data: { telefono: telefono.slice(-9), aviso: 'BIENVENIDA_PUNTOS' }, skipDuplicates: true });
        if (marca.count === 0) extra = null;
      }
      const payload = await this.payloadConPuntos(etapa, nombre, pedido.codigo, datos, medio, extra);
      const carga: CargaSaliente = {
        ...payload,
        autor: 'BOT',
        nombre,
        repartoNumero: cfg.numero,
        pedidoCodigo: pedido.codigo,
        etapa,
      };
      await t.mensajeReparto.create({
        data: { pedido_id: pedidoId, numero: cfg.numero, enviado_en: new Date(), estado: 'PENDIENTE' },
      });
      // Con «recibido + pago confirmado» en un mensaje, la etapa ACEPTADO (6) queda como ya enviada
      if (datos.pagoYaConfirmado) {
        await t.mensajeReparto.createMany({ data: [{ pedido_id: pedidoId, numero: ETAPAS_AVISO.ACEPTADO.numero, enviado_en: new Date(), estado: 'ENVIADO' }], skipDuplicates: true });
      }
      const mensaje = { telefono, tipo: 'TEXTO' as const, origen: 'AVISO_PEDIDO', pedidoId, carga };
      if (await this.outbox.encolar({ ...mensaje, clave: `pedido-${pedidoId}-${etapa}` }, t)) return true;
      // La etapa se borró para un nuevo intento (retiro, reasignación) pero la clave del outbox sigue: sin
      // sufijo el aviso se perdía en silencio. La fila de mensaje_reparto ya garantiza una sola vez por intento.
      return this.outbox.encolar({ ...mensaje, clave: `pedido-${pedidoId}-${etapa}-${Date.now()}` }, t);
    };

    let nuevo: boolean;
    try {
      nuevo = tx ? await encolar(tx) : await this.prisma.$transaction((t) => encolar(t));
    } catch (err: any) {
      if (err?.code === 'P2002') return { estado: 'YA_ENVIADO' };
      throw err;
    }
    if (!nuevo) return { estado: 'YA_ENVIADO' };

    if (medio) {
      // Pago digital: se anota el pedido en la conversación (la captura es opcional: el bot NO pasa a VALIDAR_PAGO)
      await this.marcarParaPersona(telefono, pedido, nombre);
    }

    if (!tx) this.outbox.despertar();
    this.logger.log(`Aviso ${etapa} del pedido ${pedido.codigo} encolado a ${enmascararTelefono(telefono)}`);
    return { estado: 'ENCOLADO' };
  }

  /** ¿Saldría el aviso «recibimos tu pago» (ACEPTADO de un pedido sin delivery) con los interruptores de hoy? */
  private async pagoConfirmadoSeAvisaria(db: Prisma.TransactionClient | PrismaService, pedido: { modalidad: string }): Promise<boolean> {
    if (pedido.modalidad === 'DELIVERY') return false;
    const [todos, flag] = await Promise.all([
      db.parametro.findUnique({ where: { clave: 'whatsapp_aviso_todos_pedidos_activo' } }),
      db.parametro.findUnique({ where: { clave: ETAPAS_AVISO.ACEPTADO.parametro } }),
    ]);
    return parametroActivoConDefecto(todos?.valor, true) && parametroActivoConDefecto(flag?.valor, false);
  }

  /**
   * El pago se confirmó cuando el «recibimos tu pedido» aún espera en la cola (sin salir): se le suma la línea de pago
   * y el ACEPTADO se da por enviado. Si «recibido» ya salió, devuelve false y el pago va en su propio mensaje.
   */
  private async sumarPagoAlRecibidoPendiente(db: Prisma.TransactionClient | PrismaService, pedidoId: bigint): Promise<boolean> {
    const fila = await db.salienteWhatsapp.findUnique({ where: { clave_idempotencia: `pedido-${pedidoId}-RECIBIDO` }, select: { id: true, estado: true, carga: true } });
    if (!fila || fila.estado !== 'PENDIENTE') return false;
    const carga = (fila.carga ?? {}) as unknown as CargaSaliente;
    const combinado = conPagoConfirmado({ textoLibre: carga.textoLibre, plantillaClave: String(carga.plantillaClave ?? ''), variablesPlantilla: [] });
    const r = await db.salienteWhatsapp.updateMany({
      where: { id: fila.id, estado: 'PENDIENTE' },
      data: { carga: { ...(fila.carga as object), textoLibre: combinado.textoLibre } as unknown as Prisma.InputJsonValue },
    });
    if (r.count === 0) return false;
    await db.mensajeReparto.createMany({ data: [{ pedido_id: pedidoId, numero: ETAPAS_AVISO.ACEPTADO.numero, enviado_en: new Date(), estado: 'ENVIADO' }], skipDuplicates: true });
    return true;
  }

  /** Monto, número o cuenta y titular del medio digital del pedido (mismos datos que ve la carta). */
  private async bloqueDatosPago(
    db: Prisma.TransactionClient | PrismaService,
    pedidoId: bigint,
    pedido: { total: unknown; pago_metodo: string | null; pago_preferido: string | null; puntos_ganados?: unknown },
  ): Promise<string | null> {
    try {
      const med = String(pedido.pago_preferido || pedido.pago_metodo || '').toUpperCase();
      const parametros = await db.parametro.findMany({
        where: { clave: { in: ['local_pagos', 'voucher_titular_nombre', 'voucher_yape_numero', 'voucher_plin_numero'] } },
      });
      // Pago dividido: solo la parte digital se yapea; el resto se paga al recibir
      const plan = (await db.pedidoPagoPlan.findMany({ where: { pedido_id: pedidoId }, select: { medio: true, monto: true } })).map((f) => ({
        medio: f.medio,
        monto: Number(f.monto),
      }));
      const digital = plan.length > 0 ? montoDigitalDePlan(plan) : 0;
      const montoNum = digital > 0 ? digital : montoACobrar(pedido);
      const tot = montoNum.toFixed(2);
      const resto = digital > 0 ? Math.round((plan.reduce((a, f) => a + f.monto, 0) - digital) * 100) / 100 : 0;
      const lineaResto = resto > 0 ? `\n• Los S/ ${resto.toFixed(2)} restantes los pagas al recibir tu pedido` : '';
      return `${detalleDatosPago(med, { ...mediosPagoPublicos(parametros) }, tot)}\n• Monto: S/ ${tot}${lineaResto}`;
    } catch (err: any) {
      this.logger.warn(`Datos de pago no incluidos en el aviso: ${err?.message}`);
      return null;
    }
  }

  /** Todos los datos del aviso «Recibimos tu pedido» en una sola consulta del pedido (+ una de parámetros). */
  private async resumenRecibido(db: Prisma.TransactionClient | PrismaService, pedidoId: bigint): Promise<ResumenRecibido | null> {
    const p = await db.pedido.findUnique({
      where: { id: pedidoId },
      select: {
        modalidad: true, total: true, monto_credito: true, subtotal: true, descuento: true, descuento_detalle: true, propina: true, envio: true,
        entrega_lat: true, entrega_lng: true, zona_id: true, entrega_direccion: true, entrega_referencia: true, mesa_nombre: true,
        cliente_nombre: true, cliente_telefono: true, pago_estado: true,
        comprobante_tipo: true, comprobante_doc: true, comprobante_razon: true, eta_min: true, eta_max: true,
        pago_metodo: true, pago_preferido: true, paga_con: true, programado_para: true,
        planPago: { select: { medio: true, monto: true }, orderBy: { orden: 'asc' } },
        lineas: {
          orderBy: { id: 'asc' },
          select: {
            id: true, linea_combo_id: true, nombre: true, cantidad: true, tamano: true, sabor: true, nota: true, opciones: true,
            opcionesElegidas: { select: { opcion_nombre: true, grupo_nombre: true }, orderBy: { id: 'asc' } },
            sabores: { select: { sabor_nombre: true, cantidad: true }, orderBy: { id: 'asc' } },
          },
        },
      },
    });
    if (!p || !Array.isArray(p.lineas) || p.lineas.length === 0) return null;
    const metodo = String(p.pago_preferido || p.pago_metodo || '').toUpperCase();
    const nombresMedio: Record<string, string> = { YAPE: 'Yape', PLIN: 'Plin', TRANSFERENCIA: 'transferencia', EFECTIVO: 'efectivo', TARJETA: 'tarjeta' };
    const delivery = p.modalidad === 'DELIVERY';
    const sinUbicar = delivery && (p.entrega_lat == null || p.entrega_lng == null || p.zona_id == null);
    const plan = (p.planPago ?? []).map((f) => ({ medio: String(f.medio).toUpperCase(), monto: Number(f.monto) }));
    // Efectivo a cobrar al recibir: la parte en efectivo del plan, o todo el total si paga solo en efectivo
    const planEfectivo = plan.filter((f) => f.medio === 'EFECTIVO').reduce((a, f) => a + f.monto, 0);
    const aPagarEfectivo = planEfectivo > 0 ? planEfectivo : metodo === 'EFECTIVO' && !plan.length ? montoACobrar(p) : 0;

    // Productos con su detalle; las partes de un combo van bajo su combo con sangría
    const detalleLinea = (l: (typeof p.lineas)[number]): string => {
      const opciones = l.opcionesElegidas?.length ? l.opcionesElegidas.map((o) => o.opcion_nombre) : extraerOpciones(l).map((o) => o.nombre);
      const sabores = l.sabores?.length ? l.sabores.map((x) => (x.cantidad > 1 ? `${x.cantidad} ${x.sabor_nombre}` : x.sabor_nombre)) : l.sabor ? [l.sabor] : [];
      const extras = [l.tamano, ...sabores, ...opciones].filter((x): x is string => !!x && String(x).trim() !== '');
      return `${l.cantidad} x ${l.nombre}${extras.length ? ` (${extras.join(', ')})` : ''}${l.nota ? `\n   📝 ${l.nota}` : ''}`;
    };
    const partes = new Map<string, string[]>();
    for (const l of p.lineas) {
      if (l.linea_combo_id == null) continue;
      const k = String(l.linea_combo_id);
      partes.set(k, [...(partes.get(k) ?? []), `   ◦ ${l.cantidad} x ${l.nombre}${[l.tamano, l.sabor].filter(Boolean).length ? ` (${[l.tamano, l.sabor].filter(Boolean).join(', ')})` : ''}`]);
    }
    const lineas = p.lineas
      .filter((l) => l.linea_combo_id == null)
      .map((l) => [detalleLinea(l), ...(partes.get(String(l.id)) ?? [])].join('\n'));

    // Dirección del local y tiempo prometido: si no se leen, el aviso sale sin esas líneas
    let parametros: Array<{ clave: string; valor: unknown }> = [];
    try {
      parametros = await db.parametro.findMany({ where: { clave: { in: ['local_datos', 'tiempo_prometido_min'] } } });
    } catch (err: any) {
      this.logger.warn(`Local y tiempo prometido no incluidos en el aviso: ${err?.message}`);
    }
    const param = (clave: string) => parametros.find((x) => x.clave === clave)?.valor as any;
    const localDireccion = typeof param('local_datos')?.direccion === 'string' ? param('local_datos').direccion.trim() : '';
    const prometido = Number(param('tiempo_prometido_min'));
    const tiempoEstimado = p.eta_min != null
      ? p.eta_max != null && p.eta_max !== p.eta_min ? `${p.eta_min} a ${p.eta_max}` : String(p.eta_min)
      : prometido > 0 && (delivery || p.modalidad === 'RECOJO' || p.modalidad === 'LLEVAR') ? String(prometido) : null;
    const detalles: any[] = Array.isArray(p.descuento_detalle) ? p.descuento_detalle : p.descuento_detalle ? [p.descuento_detalle] : [];
    const descuentoNombre = detalles.map((d) => d?.nombre ?? d?.codigo).filter((x) => typeof x === 'string' && x.trim()).join(', ');

    return {
      efectivo: aPagarEfectivo > 0 ? { aPagar: aPagarEfectivo, pagaCon: p.paga_con != null ? Number(p.paga_con) : null } : undefined,
      lineas,
      total: Number(p.total),
      aCredito: Number(p.monto_credito) > 0 ? Number(p.monto_credito) : null,
      medioPago: nombresMedio[metodo] ?? (metodo ? metodo.toLowerCase() : 'por coordinar'),
      envioPorConfirmar: sinUbicar,
      programadoPara: p.programado_para ? p.programado_para.toISOString() : null,
      envio: delivery && !sinUbicar && p.envio != null ? Number(p.envio) : null,
      modalidad: p.modalidad,
      direccion: p.entrega_direccion?.trim() || null,
      referencia: p.entrega_referencia?.trim() || null,
      localDireccion: localDireccion || null,
      mesa: p.mesa_nombre?.trim() || null,
      clienteNombre: p.cliente_nombre?.trim() || null,
      clienteTelefono: p.cliente_telefono?.trim() || null,
      subtotal: p.subtotal != null ? Number(p.subtotal) : null,
      descuento: Number(p.descuento ?? 0),
      descuentoNombre: descuentoNombre || null,
      propina: Number(p.propina ?? 0),
      pagos: plan.length > 1 ? plan : undefined,
      conTarjeta: plan.some((f) => f.medio === 'TARJETA') || (metodo === 'TARJETA' && !plan.length),
      pagoEstado: p.pago_estado,
      comprobanteTipo: p.comprobante_tipo,
      comprobanteDoc: p.comprobante_doc,
      comprobanteRazon: p.comprobante_razon,
      tiempoEstimado,
    };
  }

  /** Enlace a la carta con el seguimiento del pedido (código y token firmado). Null sin origen público. */
  private enlaceSeguimiento(pedidoId: bigint, codigo: string): string | null {
    const origen = urlPublicaCarta((clave) => process.env[clave]);
    if (!origen) return null;
    return enlaceSeguimientoCarta(origen, codigo, pedidoId);
  }

  /**
   * Rango «25 a 30» del aviso SALIDA: zona del pedido, recorrido de la ruta del repartidor (pedidos EN_CAMINO)
   * y empaque. Sin datos suficientes devuelve null y el aviso usa tiempo_prometido_min.
   */
  private async tiempoEstimadoSalida(db: Prisma.TransactionClient | PrismaService, pedidoId: bigint): Promise<string | null> {
    const pedido = await db.pedido.findUnique({
      where: { id: pedidoId },
      select: {
        id: true,
        entrega_lat: true,
        entrega_lng: true,
        repartidor_party_id: true,
        zona: { select: { minutos_min: true, minutos_max: true } },
        lineas: { select: { cantidad: true } },
      },
    });
    if (!pedido) return null;
    const cfg = await leerConfigEta(db as PrismaService);
    const ruta = pedido.repartidor_party_id
      ? await db.pedido.findMany({
          where: { repartidor_party_id: pedido.repartidor_party_id, estado: 'EN_CAMINO' },
          select: { id: true, entrega_lat: true, entrega_lng: true },
        })
      : [];
    const lat = pedido.entrega_lat == null ? null : Number(pedido.entrega_lat);
    const lng = pedido.entrega_lng == null ? null : Number(pedido.entrega_lng);
    const rango = calcularEtaEntrega(
      {
        id: pedido.id.toString(),
        zonaMin: pedido.zona?.minutos_min ?? null,
        zonaMax: pedido.zona?.minutos_max ?? null,
        lat,
        lng,
        unidades: pedido.lineas.reduce((s, l) => s + Number(l.cantidad || 0), 0),
        ruta: ruta
          .filter((p) => p.entrega_lat != null && p.entrega_lng != null)
          .map((p) => ({ id: p.id.toString(), lat: Number(p.entrega_lat), lng: Number(p.entrega_lng) })),
      },
      cfg,
    );
    if (!rango) return null;
    // Lo prometido queda guardado: el seguimiento cuenta desde la salida con este mismo rango
    await db.pedido.update({ where: { id: pedidoId }, data: { eta_min: rango.min, eta_max: rango.max } });
    return formatearEta(rango, cfg.respaldoMin);
  }

  /**
   * Línea de puntos del aviso: RECIBIDO del primer pedido de un celular con puntos (bienvenida, con enlace a la carta)
   * y ENTREGADO de un pedido que ya sumó puntos («Ganaste N puntos. Total: M»). Solo lee; la marca se escribe al encolar.
   */
  private async extraPuntos(
    db: Prisma.TransactionClient | PrismaService,
    etapa: EtapaAvisoReparto,
    pedido: { canal: string; party_id: bigint | null; cliente_party_id: bigint | null; puntos_ganados: unknown },
  ): Promise<ExtraPuntos | null> {
    const cliente = partyClienteDelPedido(pedido);
    if (!cliente) return null;
    if (etapa === 'RECIBIDO') {
      const flag = await db.parametro.findUnique({ where: { clave: 'whatsapp_aviso_bienvenida_puntos_activo' } });
      if (!parametroActivoConDefecto(flag?.valor, whatsappSimulado())) return null;
      const origen = urlPublicaCarta((clave) => process.env[clave]);
      if (!origen) return null;
      return { tipo: 'BIENVENIDA', enlace: `${origen}/?puntos=1` };
    }
    if (etapa === 'ENTREGADO') {
      const ganados = Number(pedido.puntos_ganados ?? 0);
      if (ganados <= 0) return null;
      const flag = await db.parametro.findUnique({ where: { clave: 'whatsapp_aviso_puntos_ganados_activo' } });
      if (!parametroActivoConDefecto(flag?.valor, whatsappSimulado())) return null;
      const saldo = await db.customerDetail.findFirst({
        where: { party_role: { party_id: cliente, rol: 'CLIENTE', hasta: null } },
        select: { puntos: true },
      });
      return { tipo: 'PUNTOS', ganados, total: Number(saldo?.puntos ?? 0) };
    }
    return null;
  }

  private async payloadConPuntos(
    etapa: EtapaAvisoReparto,
    nombre: string,
    codigo: string,
    datos: DatosAviso,
    medio: string | null,
    extra: ExtraPuntos | null,
  ): Promise<PayloadAvisoReparto> {
    let base = await this.construirPayload(etapa, nombre, codigo, datos, medio);
    if (extra?.tipo === 'BIENVENIDA') base = conBienvenidaPuntos(base, nombre, codigo, extra.enlace, !medio);
    if (extra?.tipo === 'PUNTOS') return conPuntosEntregado(base, nombre, codigo, extra.ganados, extra.total);
    // Con ventana abierta sale el texto libre (ya pide la ubicación); la plantilla solo rige fuera de ella
    if (etapa === 'RECIBIDO' && datos.plantillaUbicacion && datos.resumen?.envioPorConfirmar) {
      return conPlantillaUbicacion(base, nombre, codigo, medio);
    }
    return etapa === 'RECIBIDO' && datos.pagoYaConfirmado ? conPagoConfirmado(base) : base;
  }

  /** Anota el pedido que espera captura en la conversación, sin tomar el chat: si el cliente manda la foto se enlaza. */
  private async marcarParaPersona(
    telefono: string,
    pedido: { id: bigint; codigo: string; total: unknown; pago_metodo: string | null; pago_preferido: string | null },
    nombre: string,
  ) {
    try {
      const conversacion = await this.prisma.conversacion.upsert({
        where: { telefono },
        update: { ultima_actividad: new Date() },
        create: { telefono, nombre_contacto: nombre },
        select: { id: true, flujo: true },
      });
      await anotarPagoEnFlujo(this.prisma, conversacion, pedido);
    } catch (err: any) {
      this.logger.error(`No se pudo dejar el pedido ${pedido.codigo} para revisión de pago: ${err?.message}`, err?.stack);
    }
  }

  private async construirPayload(
    etapa: EtapaAvisoReparto,
    nombre: string,
    codigo: string,
    datos: DatosAviso,
    medioDigital: string | null,
  ): Promise<PayloadAvisoReparto> {
    switch (etapa) {
      case 'RECIBIDO':
        return medioDigital
          ? TEXTOS_REPARTO.recibidoDigital(nombre, codigo, medioDigital, datos.enlaceSeguimiento, datos.resumen, datos.datosPago)
          : TEXTOS_REPARTO.recibidoEfectivo(nombre, codigo, datos.enlaceSeguimiento, datos.plantillaSeguimiento, datos.resumen);
      case 'ACEPTADO':
        return datos.pagoConfirmado ? TEXTOS_REPARTO.pagoConfirmado(nombre, codigo, datos.pagoConfirmado === 'SIMPLE') : TEXTOS_REPARTO.aceptado(nombre, codigo);
      case 'LISTO':
        return TEXTOS_REPARTO.listo(nombre, codigo);
      case 'LISTO_RECOJO':
        return TEXTOS_REPARTO.listoRecojo(nombre, codigo);
      case 'ASIGNADO':
        return TEXTOS_REPARTO.asignado(nombre, codigo, datos.repartidorNombre ?? 'nuestro repartidor');
      case 'SALIDA': {
        if (datos.tiempoTexto) return TEXTOS_REPARTO.salida(nombre, codigo, datos.tiempoTexto);
        const p = await this.prisma.parametro.findUnique({ where: { clave: 'tiempo_prometido_min' } });
        return TEXTOS_REPARTO.salida(nombre, codigo, String(Number(p?.valor ?? 30)));
      }
      case 'LLEGADA':
        return TEXTOS_REPARTO.llegada(nombre, codigo);
      case 'INSISTENCIA':
        return TEXTOS_REPARTO.insistencia(nombre, codigo, String(Math.floor(datos.minutos ?? 0)));
      case 'ESPERA_AGOTADA':
        return TEXTOS_REPARTO.esperaAgotada(nombre, codigo);
      case 'RETIRO':
        return TEXTOS_REPARTO.retiro(nombre, codigo, this.costoReprogramacion(datos.recargo, datos.recargoModo));
      case 'REENVIADO':
        return TEXTOS_REPARTO.reenviado(nombre, codigo);
      case 'REPROG_RECIBIDA':
        return TEXTOS_REPARTO.reprogramacionRecibida(nombre, codigo);
      case 'REPROG_CANCELADA':
        return TEXTOS_REPARTO.reprogramacionCancelada(nombre, codigo);
      case 'REPROG_SIN_RESPUESTA':
        return TEXTOS_REPARTO.reprogramacionSinRespuesta(nombre, codigo);
      case 'ENTREGADO':
        return TEXTOS_REPARTO.entregado(nombre, codigo);
      case 'VOUCHER_RECORDATORIO':
        return TEXTOS_REPARTO.voucherRecordatorio(nombre, codigo);
    }
  }

  private montoSoles(monto?: number): string {
    return `S/ ${(monto ?? 0).toFixed(2)}`;
  }

  /** Frase exacta del costo que se le dice al cliente antes de su SÍ/NO (el mismo monto que se cobra). */
  private costoReprogramacion(recargo?: number, modo?: DatosAviso['recargoModo']): string {
    if ((recargo ?? 0) <= 0) return 'Volver a enviarlo no tiene costo adicional.';
    const detalle = modo === 'IGUAL_ENVIO' ? ' (el mismo del delivery)' : '';
    return `Volver a enviarlo tiene un costo de ${this.montoSoles(recargo)}${detalle}, que pagarías en la puerta o a Caja.`;
  }
}

/**
 * Simulación de un DÍA COMPLETO de delivery con alertas «VERIFICAR COBRO» (03/12/2026).
 *
 * Reutiliza el mini Prisma en memoria de cierre-invariantes-delivery.spec.ts (copiado: no se exporta) y ejecuta los servicios
 * reales (liquidación, ajustar pago, verificar cobro, anulación con devolución, cierre de caja).
 * Invariante central: el mismo dinero nunca se cuenta dos veces (efectivo y digital) ni se pierde:
 *   contado = (esperadoEfectivo - apertura) + sistemaYape + Plin + Transferencia + Tarjeta  (con propinas fuera de estos escenarios)
 * y, mientras el repartidor no entregue el efectivo de un pedido, ese efectivo es deuda suya (listarRepartidoresPorLiquidar).
 * Los `it.skip('HUECO …')` son escenarios que fallan por un bug de producción (causa y archivo:línea en el comentario).
 */
jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
jest.mock('../salon/salon.service', () => ({ SalonService: class {} }));
jest.mock('../comprobantes/comprobantes.service', () => ({ ComprobantesService: class {} }));

import { Prisma } from '@prisma/client';
import { CierreService } from './cierre.service';
import { CobrosService } from '../caja/cobros.service';
import { AjustarPagoService } from '../pedidos-admin/ajustar-pago.service';
import { VerificarCobroService } from '../pedidos-admin/verificar-cobro.service';
import { AnulacionPagadoService } from '../pedidos-admin/anulacion-pagado.service';
import { DevolucionPedidoService } from '../pedidos-admin/devolucion-pedido.service';
import { CambioUbicacionService } from '../pedidos-admin/cambio-ubicacion.service';
import { PagoPlanService } from '../pedidos/pago-plan.service';
import { obtenerFechaHoraLima } from '../local/local.util';
import { ESTADO_REPROG, NUMERO_PREGUNTA_REPROG } from '../chatbot/servicios/reprogramacion.service';

// ───────────────────────── mini Prisma en memoria ─────────────────────────
type Fila = any;
type Rel = { t: string; local: string; remote: string; many: boolean };

const RELACIONES: Record<string, Record<string, Rel>> = {
  pedido: {
    cobros: { t: 'cobro', local: 'id', remote: 'pedido_id', many: true },
    planPago: { t: 'pedidoPagoPlan', local: 'id', remote: 'pedido_id', many: true },
    devolucion: { t: 'devolucionPedido', local: 'id', remote: 'pedido_id', many: false },
    repartidor: { t: 'party', local: 'repartidor_party_id', remote: 'id', many: false },
    mensajesReparto: { t: 'mensajeReparto', local: 'id', remote: 'pedido_id', many: true },
    comprobante: { t: 'comprobante', local: 'id', remote: 'pedido_id', many: true },
    verificaciones: { t: 'cobroVerificacion', local: 'id', remote: 'pedido_id', many: true },
  },
  cobroVerificacion: {
    pedido: { t: 'pedido', local: 'pedido_id', remote: 'id', many: false },
  },
  cobro: {
    pagos: { t: 'cobroPago', local: 'id', remote: 'cobro_id', many: true },
    caja: { t: 'caja', local: 'caja_id', remote: 'id', many: false },
    pedido: { t: 'pedido', local: 'pedido_id', remote: 'id', many: false },
  },
};
const TABLAS = [
  'pedido', 'pedidoPagoPlan', 'cobro', 'cobroPago', 'movimientoCaja', 'liquidacion', 'devolucionPedido', 'consumoPersonal',
  'caja', 'comprobante', 'pedidoEstadoHistorial', 'cierreCaja', 'cierreMedio', 'cierreAjusteMedio', 'pedidoCambioUbicacion', 'party', 'mensajeReparto', 'pedidoAdelanto', 'cobroVerificacion', 'voucherPago', 'notificacion',
];

const norm = (v: any) => (v instanceof Date ? v.getTime() : v && typeof v === 'object' && typeof v.toNumber === 'function' ? v.toNumber() : v);
const igual = (a: any, b: any) => String(norm(a)) === String(norm(b));
const esOperador = (c: any) => c !== null && typeof c === 'object' && !(c instanceof Date) && typeof c.toNumber !== 'function';

function crearDb() {
  const t: Record<string, Fila[]> = Object.fromEntries(TABLAS.map((n) => [n, []]));
  const seq: Record<string, bigint> = {};
  const db: any = { t };

  const relacionados = (tabla: string, fila: Fila, clave: string) => {
    const r = RELACIONES[tabla]?.[clave];
    if (!r) return null;
    const filas = (t[r.t] ?? []).filter((x) => x[r.remote] != null && fila[r.local] != null && igual(x[r.remote], fila[r.local]));
    return { r, filas };
  };

  const coincide = (tabla: string, fila: Fila, where: any): boolean => {
    if (!where) return true;
    return Object.entries(where).every(([k, c]: [string, any]) => {
      if (k === 'OR') return (c as any[]).some((w) => coincide(tabla, fila, w));
      if (k === 'AND') return (c as any[]).every((w) => coincide(tabla, fila, w));
      const rel = relacionados(tabla, fila, k);
      if (rel) {
        const sub = (f: Fila) => coincide(rel.r.t, f, undefined);
        void sub;
        if ('none' in c) return !rel.filas.some((f) => coincide(rel.r.t, f, c.none));
        if ('some' in c) return rel.filas.some((f) => coincide(rel.r.t, f, c.some));
        if ('is' in c) return rel.filas.some((f) => coincide(rel.r.t, f, c.is));
        return rel.filas.some((f) => coincide(rel.r.t, f, c));
      }
      const v = fila[k];
      if (c === null) return v == null;
      if (!esOperador(c)) return igual(v, c);
      return Object.entries(c).every(([op, x]: [string, any]) => {
        if (op === 'notIn') return !(x as any[]).some((y) => igual(v, y));
        if (op === 'in') return (x as any[]).some((y) => igual(v, y));
        if (op === 'not') return x === null ? v != null : !igual(v, x);
        if (op === 'gte') return v != null && Number(norm(v)) >= Number(norm(x));
        if (op === 'gt') return v != null && Number(norm(v)) > Number(norm(x));
        if (op === 'lt') return v != null && Number(norm(v)) < Number(norm(x));
        if (op === 'equals') return igual(v, x);
        return true;
      });
    });
  };

  const proyectar = (tabla: string, fila: Fila, args: any): Fila => {
    const out: Fila = { ...fila };
    const pedidos = { ...(args?.include ?? {}), ...(args?.select ?? {}) };
    for (const [k, sub] of Object.entries(pedidos) as [string, any][]) {
      const rel = relacionados(tabla, fila, k);
      if (!rel || !sub) continue;
      let filas = rel.filas.filter((f) => coincide(rel.r.t, f, sub?.where));
      if (sub?.take) filas = filas.slice(0, sub.take);
      const hijos = filas.map((f) => proyectar(rel.r.t, f, sub === true ? {} : sub));
      out[k] = rel.r.many ? hijos : (hijos[0] ?? null);
    }
    return out;
  };

  const limpiar = (data: Fila) => {
    const o: Fila = {};
    for (const [k, v] of Object.entries(data)) o[k] = v && typeof v === 'object' && !(v instanceof Date) && typeof (v as any).toNumber === 'function' ? (v as any).toNumber() : v;
    return o;
  };

  for (const nombre of TABLAS) {
    const filas = t[nombre];
    const crear = (data: Fila) => {
      const { pagos, ...resto } = data;
      seq[nombre] = (seq[nombre] ?? 0n) + 1n;
      const fila: Fila = { id: seq[nombre] + 1000n, creado_en: new Date(), anulado_en: null, ...limpiar(resto) };
      filas.push(fila);
      if (pagos?.create) for (const p of pagos.create) db.cobroPago.create({ data: { origen: 'MANUAL', ...p, cobro_id: fila.id } });
      return fila;
    };
    db[nombre] = {
      findMany: async (a: any = {}) => filas.filter((f) => coincide(nombre, f, a.where)).map((f) => proyectar(nombre, f, a)),
      findFirst: async (a: any = {}) => {
        const f = filas.find((x) => coincide(nombre, x, a.where));
        return f ? proyectar(nombre, f, a) : null;
      },
      findUnique: async (a: any = {}) => {
        const f = filas.find((x) => coincide(nombre, x, a.where));
        return f ? proyectar(nombre, f, a) : null;
      },
      count: async (a: any = {}) => filas.filter((f) => coincide(nombre, f, a.where)).length,
      create: async (a: any) => proyectar(nombre, crear(a.data), a),
      createMany: async (a: any) => (a.data as Fila[]).map(crear).length,
      update: async (a: any) => {
        const f = filas.find((x) => coincide(nombre, x, a.where));
        if (!f) throw new Error(`update ${nombre}: no existe`);
        Object.assign(f, limpiar(a.data));
        return { ...f };
      },
      updateMany: async (a: any) => {
        const ms = filas.filter((x) => coincide(nombre, x, a.where));
        ms.forEach((f) => Object.assign(f, limpiar(a.data)));
        return { count: ms.length };
      },
      delete: async (a: any) => {
        const i = filas.findIndex((x) => coincide(nombre, x, a.where));
        if (i >= 0) filas.splice(i, 1);
        return {};
      },
      deleteMany: async (a: any = {}) => {
        const ms = filas.filter((x) => coincide(nombre, x, a.where));
        ms.forEach((f) => filas.splice(filas.indexOf(f), 1));
        return { count: ms.length };
      },
    };
  }
  // Tablas que los servicios consultan pero estos escenarios no usan: vacías
  const vacia = { findMany: async () => [], findFirst: async () => null, findUnique: async () => null, count: async () => 0 };
  const base = db;
  const proxy: any = new Proxy(base, { get: (o, k: string) => (k in o ? o[k] : k === '$queryRaw' ? async () => [] : k === '$transaction' ? async (fn: any) => fn(proxy) : vacia) });
  return proxy;
}

// ───────────────────────── armado de escenario ─────────────────────────
const HOY = obtenerFechaHoraLima().fechaIso;
const AHORA = new Date();
const REP = 50n;
const cajero: any = { partyId: 2n, rol: 'CAJERO' };
const admin: any = { partyId: 1n, rol: 'ADMIN' };

function montar(apertura = 100) {
  const db = crearDb();
  const auditoria: any = { registrar: jest.fn().mockResolvedValue(undefined) };
  const eventos: any = { emitirAdmin: jest.fn() };
  const cobros = new CobrosService(db, {} as any, auditoria, eventos);
  const cierre = new CierreService(db, {} as any, auditoria, eventos, cobros);
  const ajustar = new AjustarPagoService(db, auditoria, new PagoPlanService(), eventos);
  const verificar = new VerificarCobroService(db, auditoria, ajustar, eventos);
  const anulacion = new AnulacionPagadoService(db, auditoria, cobros);
  const devolucion = new DevolucionPedidoService(db, auditoria, { anularElectronico: jest.fn() } as any);
  const ubicacion = new CambioUbicacionService(db, {} as any, auditoria, {} as any, eventos);

  db.t.party.push({ id: REP, persona: { nombres: 'Rep', apellidos: 'Idor' } }, { id: 2n, persona: { nombres: 'Caj', apellidos: 'Ero' } });
  const caja = { id: 1n, fecha: new Date(`${HOY}T00:00:00.000Z`), apertura, estado: 'ABIERTA' };
  db.t.caja.push(caja);

  let n = 0;
  /** Pedido delivery ENTREGADO por el repartidor 50 (total 50, envío 5). */
  const pedido = (extra: Fila = {}, plan: Array<[string, number]> = []) => {
    n += 1;
    const p: Fila = {
      id: BigInt(500 + n), codigo: `CP-T${n}`, modalidad: 'DELIVERY', estado: 'ENTREGADO', repartidor_party_id: REP,
      entregado_en: AHORA, liquidado_en: null, total: 50, envio: 5, propina: 0, monto_credito: 0, adelanto_total: 0,
      pago_estado: 'PENDIENTE', pago_metodo: 'EFECTIVO', pago_preferido: 'EFECTIVO', canal: 'CAJA', party_id: null,
      cobro_mozo_en: null, paga_con: null, es_personal: false, creado_en: AHORA, ...extra,
    };
    db.t.pedido.push(p);
    plan.forEach(([medio, monto], i) => db.t.pedidoPagoPlan.push({ id: BigInt(9000 + n * 10 + i), pedido_id: p.id, medio, monto, orden: i }));
    return p;
  };
  /** Lo que hace Caja al cobrar: un cobro vigente con un renglón por medio [medio, venta, propina]. */
  const cobrar = (p: Fila, pagos: Array<[string, number, number?]>, cajaId: bigint = caja.id, total?: number) => {
    const c: Fila = {
      id: BigInt(7000 + db.t.cobro.length), pedido_id: p.id, caja_id: cajaId, credito_personal: false, anulado_en: null, en: AHORA,
      total: total ?? pagos.reduce((a, x) => a + x[1], 0),
    };
    db.t.cobro.push(c);
    pagos.forEach(([medio, monto, propina], i) =>
      db.t.cobroPago.push({ id: 8000n + c.id * 10n + BigInt(i), cobro_id: c.id, medio, monto, propina: propina ?? 0, origen: 'MANUAL', recibido: null, vuelto: null }),
    );
    p.pago_estado = 'PAGADO';
    return c;
  };
  /** Captura vigente y legible del pago digital (lo que Caja ya validó): sin ella la liquidación marca «VERIFICAR COBRO». */
  const captura = (p: Fila, medio = 'YAPE') => db.t.voucherPago.push({ id: BigInt(9500 + db.t.voucherPago.length), pedido_id: p.id, medio, semaforo: 'CONFIABLE', reemplazado_en: null });
  const montos = () => cierre.calcularMontosSistema(caja.id);
  const pendiente = async () => (await cierre.listarRepartidoresPorLiquidar()).reduce((a, r) => a + r.pendiente, 0);
  const liquidar = (entregado: number) => cierre.liquidarRepartidor({ repartidorPartyId: String(REP), entregado } as any, cajero);
  return { db, caja, pedido, cobrar, captura, verificar, montos, pendiente, liquidar, cierre, cobros, ajustar, anulacion, devolucion, ubicacion, auditoria };
}

const r2 = (n: number) => Math.round(n * 100) / 100;


// ───────────────────────── simulación del día ─────────────────────────
const rep: any = { partyId: REP, rol: 'REPARTIDOR', roles: ['REPARTIDOR'] };
type S = ReturnType<typeof montar>;
const APERTURA = 100;
/** Dinero contado por el cierre sin la apertura: efectivo + todos los medios digitales. Nunca debe duplicar ni perder. */
const contado = (m: any) => r2(m.esperadoEfectivo - APERTURA + m.sistemaYape + m.sistemaPlin + m.sistemaTransferencia + m.sistemaTarjeta);
const pendientesAlerta = (s: S) => s.db.t.cobroVerificacion.filter((v: any) => v.estado === 'PENDIENTE');
const alertaDe = (s: S, p: Fila) => s.db.t.cobroVerificacion.find((v: any) => v.pedido_id === p.id && v.estado === 'PENDIENTE');
const declarar = (s: S, p: Fila, plan: Array<[string, number]>, usuario: any = rep) => s.ajustar.ajustar(p.id, { plan: plan.map(([medio, monto]) => ({ medio, monto })) }, usuario);
const resolver = (s: S, p: Fila, dto: any) => s.verificar.resolver(String(alertaDe(s, p).id), dto, cajero);
const cobrosVigentes = (s: S, p: Fila) => s.db.t.cobro.filter((c: any) => c.pedido_id === p.id && !c.anulado_en);
const foto = async (s: S) => JSON.stringify({ m: await s.montos(), pend: await s.pendiente(), cobros: s.db.t.cobro.length, liq: s.db.t.liquidacion.length }, (_k, v) => (typeof v === 'bigint' ? String(v) : v));

/**
 * Día realista: 7 deliveries (venta real total = 310) con apertura 100. Los medios mixtos llevan renglones de plan (el plan solo
 * se guarda con 2 o más medios; ver el HUECO de «un solo medio» más abajo).
 *  A efectivo 50 · B Yape 50 con captura (Caja) · C Yape 30 sin captura + ef 20 · D tarjeta 30 + ef 20 · E tarjeta 20 + ef 30
 *  F crédito del personal (envío 10 al contado) · G Yape 30 sin captura + ef 20
 */
async function dia() {
  const s = montar(APERTURA);
  const A = s.pedido();
  const B = s.pedido({ pago_metodo: 'YAPE', pago_preferido: 'YAPE' });
  s.captura(B, 'YAPE');
  s.cobrar(B, [['YAPE', 50]]);
  const C = s.pedido();
  await declarar(s, C, [['YAPE', 30], ['EFECTIVO', 20]]);
  const D = s.pedido();
  await declarar(s, D, [['TARJETA', 30], ['EFECTIVO', 20]]);
  const E = s.pedido();
  await declarar(s, E, [['TARJETA', 20], ['EFECTIVO', 30]]);
  const F = s.pedido({ total: 50, monto_credito: 40, es_personal: true, pago_metodo: 'EFECTIVO' });
  const G = s.pedido();
  await declarar(s, G, [['YAPE', 30], ['EFECTIVO', 20]]);
  return { s, A, B, C, D, E, F, G };
}
const EFECTIVO_REAL = 150; // A50 + C20 + D20 + E30 + F10 + G20

describe('Día completo de delivery con VERIFICAR COBRO', () => {
  it('paso 0 (antes de liquidar): cajón intacto, solo B (Caja) cuenta; toda la deuda es del repartidor y hay 4 alertas', async () => {
    const { s } = await dia();
    const m = await s.montos();
    expect(m).toMatchObject({ esperadoEfectivo: 100, sistemaYape: 50, sistemaTarjeta: 0 });
    expect(m.porVerificar?.total).toBe(0);
    expect(await s.pendiente()).toBe(150); // solo el efectivo seguro: A50 + C20 + D20 + E30 + F10 + G20 (la alerta ya no retiene lo digital como deuda de efectivo)
    expect(pendientesAlerta(s).map((v: any) => [v.medio, Number(v.monto)]).sort()).toEqual([['TARJETA', 20], ['TARJETA', 30], ['YAPE', 30], ['YAPE', 30]]);
  });

  it('el repartidor liquida con las 4 alertas pendientes: entrega solo el efectivo real (150); nada se cuenta dos veces ni se pierde', async () => {
    const { s } = await dia();
    await s.liquidar(EFECTIVO_REAL);
    const m = await s.montos();
    expect(m).toMatchObject({ esperadoEfectivo: 250, sistemaYape: 110, sistemaTarjeta: 50, liquidadoEfectivo: 150 });
    expect(m.porVerificar).toEqual({ yape: 60, plin: 0, transferencia: 0, tarjeta: 50, total: 110 });
    expect(contado(m)).toBe(310); // verdad: 310 vendidos; todo contado, una vez
    expect(s.db.t.liquidacion[0]).toMatchObject({ esperado: 150, entregado: 150 }); // sin diferencia: lo digital pendiente no se exige como efectivo (queda en «por verificar»)
    expect(await s.pendiente()).toBe(0);
    expect(pendientesAlerta(s)).toHaveLength(4);
    await expect(s.liquidar(10)).rejects.toMatchObject({ response: { codigo: 'SIN_EFECTIVO_PENDIENTE' } });
  });

  it('Caja CONFIRMA C y CORRIGE D a Yape: el total contado no cambia en ningún paso, solo se reparte por medio', async () => {
    const { s, C, D } = await dia();
    await s.liquidar(EFECTIVO_REAL);

    const a0 = await foto(s);
    await resolver(s, C, { accion: 'CONFIRMAR', nota: 'Op 8821' });
    let m = await s.montos();
    expect(m).toMatchObject({ esperadoEfectivo: 250, sistemaYape: 110, sistemaTarjeta: 50 });
    expect(m.porVerificar).toEqual({ yape: 30, plin: 0, transferencia: 0, tarjeta: 50, total: 80 });
    expect(contado(m)).toBe(310);
    expect((await foto(s)).replace(/"porVerificar":\{[^}]*\}/, '')).toBe(a0.replace(/"porVerificar":\{[^}]*\}/, '')); // salvo «por verificar», idéntico

    await resolver(s, D, { accion: 'CORREGIR', medioReal: 'YAPE', nota: 'Era Yape' });
    m = await s.montos();
    expect(m).toMatchObject({ esperadoEfectivo: 250, sistemaYape: 140, sistemaTarjeta: 20 });
    expect(m.porVerificar).toEqual({ yape: 30, plin: 0, transferencia: 0, tarjeta: 20, total: 50 });
    expect(contado(m)).toBe(310);
    expect(cobrosVigentes(s, D)).toHaveLength(1);
    expect(await s.pendiente()).toBe(0);
  });

  // Verdad: G fue efectivo (30 + 20 = 50 en la mano del repartidor, que entregó solo los 20 seguros). Al RECHAZAR tras liquidar se quita el
  // Yape asentado (30) y G vuelve a deuda: el repartidor debe esos 30 de efectivo y los entrega en una 2.ª liquidación.
  it('RECHAZAR una alerta DESPUÉS de liquidar devuelve el efectivo a la deuda del repartidor (30) y se entrega en una 2.ª liquidación', async () => {
    const { s, G } = await dia();
    await s.liquidar(EFECTIVO_REAL);
    await resolver(s, G, { accion: 'RECHAZAR', nota: 'No llegó el Yape' });
    expect(G.liquidado_en).toBeNull();
    const m = await s.montos();
    expect(m).toMatchObject({ esperadoEfectivo: 250, sistemaYape: 80 });
    expect(contado(m)).toBe(280); // faltan 30: en la mano del repartidor
    expect(await s.pendiente()).toBe(30);
    await s.liquidar(30);
    expect(contado(await s.montos())).toBe(310);
    expect(await s.pendiente()).toBe(0);
  });

  it('RECHAZAR ANTES de liquidar: vuelve a efectivo, la deuda sube de 150 a 180 y se entrega en la liquidación (nada duplicado)', async () => {
    const { s, G } = await dia();
    await resolver(s, G, { accion: 'RECHAZAR', nota: 'No llegó el Yape' });
    expect(G.pago_metodo).toBe('EFECTIVO');
    expect(await s.pendiente()).toBe(180); // G pasó de «ef 20 seguro» a «ef 50»: +30 de deuda real (150 → 180)
    expect(pendientesAlerta(s)).toHaveLength(3);
    await s.liquidar(180); // A50 + C20 + D20 + E30 + F10 + G50
    const m = await s.montos();
    expect(m).toMatchObject({ esperadoEfectivo: 280, sistemaYape: 80, sistemaTarjeta: 50 });
    expect(contado(m)).toBe(310);
    expect(cobrosVigentes(s, G)).toHaveLength(0);
  });

  // OJO (falla a propósito, ver informe): si entrega los 30 de G ANTES del rechazo, la liquidación registra esperado 150 / entregado 180 y al rechazar G vuelve a deuda
  // completa: el sobrante ya entregado (+30) no se descuenta y el sistema le pide esos 30 otra vez.
  it('día completo con rechazo de G: el repartidor liquida los 30 de G aparte y el día cuadra y cierra', async () => {
    const { s, C, D, E, G } = await dia();
    await s.liquidar(EFECTIVO_REAL);
    await resolver(s, C, { accion: 'CONFIRMAR', nota: 'Op 8821' });
    await resolver(s, D, { accion: 'CORREGIR', medioReal: 'YAPE' });
    await resolver(s, G, { accion: 'RECHAZAR' });
    await resolver(s, E, { accion: 'CONFIRMAR', nota: 'Lote 77' });
    expect(await s.pendiente()).toBe(30); // G era efectivo: el repartidor aún no entregó esos 30
    await s.liquidar(30);
    const m = await s.montos();
    expect(m.porVerificar?.total).toBe(0);
    expect(m).toMatchObject({ esperadoEfectivo: 280, sistemaYape: 110, sistemaTarjeta: 20 });
    expect(contado(m)).toBe(310);
    expect(await s.pendiente()).toBe(0);
    await s.cierre.cerrar({ efectivoTotal: 280 } as any, cajero);
    expect(s.db.t.cierreCaja[0]).toMatchObject({ resultado: 'CUADRA' });
  });

  // Un solo medio declarado por el repartidor (Yape/tarjeta por el total) NO guarda renglones de plan (ajustar-pago.service.ts:198 solo si >1):
  // la alerta debe sobrevivir a la liquidación y el cobro digital asentarse igual (cierre.service.ts ~l.1316-1322).
  // Sin efectivo seguro el pedido no entra a la liquidación: su cobro digital se asienta al resolver la alerta (VerificarCobroService.asentarCobroDigital).
  it('un delivery con UN solo medio digital/tarjeta (sin renglones de plan): alerta y cobro sobreviven a la liquidación', async () => {
    const s = montar(APERTURA);
    const A = s.pedido();
    const T = s.pedido();
    await declarar(s, T, [['TARJETA', 50]]);
    const Y = s.pedido();
    await declarar(s, Y, [['YAPE', 50]]);
    expect(s.db.t.pedidoPagoPlan).toHaveLength(0);
    expect(await s.pendiente()).toBe(50); // solo A es efectivo seguro; T e Y (tarjeta/Yape por el total) no se exigen como efectivo
    await s.liquidar(50); // solo A es efectivo real
    const m = await s.montos();
    expect(pendientesAlerta(s).map((v: any) => v.pedido_id).sort()).toEqual([T.id, Y.id].sort());
    // Un delivery solo-digital no se asienta al liquidar (no trae efectivo): se asienta cuando Caja resuelve la alerta
    expect(m).toMatchObject({ esperadoEfectivo: 150, sistemaTarjeta: 0, sistemaYape: 0 });
    expect(contado(m)).toBe(50);
    await resolver(s, T, { accion: 'CONFIRMAR', nota: 'Lote 1' });
    expect(await s.montos()).toMatchObject({ sistemaTarjeta: 50, sistemaYape: 0 });
    expect(T.pago_estado).toBe('PAGADO');
    await resolver(s, Y, { accion: 'RECHAZAR' });
    expect(Y.pago_metodo).toBe('EFECTIVO');
    expect(await s.pendiente()).toBe(50); // el Yape 50 no existió: es efectivo que el repartidor debe entregar
    await s.liquidar(50);
    expect(contado(await s.montos())).toBe(150); // A 50 + T 50 + Y 50, cada uno una vez
    void A;
  });

  describe('casos borde', () => {
    it('CIERRE DE CAJA con alertas abiertas: 409 COBROS_POR_VERIFICAR; al resolverlas cierra y cada medio trae lo contado una vez', async () => {
      const { s, C, D, E, G } = await dia();
      await s.liquidar(EFECTIVO_REAL);
      expect(contado(await s.montos())).toBe(310);
      await expect(s.cierre.cerrar({ efectivoTotal: 250 } as any, cajero)).rejects.toMatchObject({ status: 409, response: { codigo: 'COBROS_POR_VERIFICAR' } });
      expect(s.db.t.cierreCaja).toHaveLength(0);
      expect(pendientesAlerta(s)).toHaveLength(4); // nada se resolvió solo
      for (const p of [C, D, E, G]) await resolver(s, p, { accion: 'CONFIRMAR', nota: 'Op ok' });
      expect(pendientesAlerta(s)).toHaveLength(0);
      await s.cierre.cerrar({ efectivoTotal: 250 } as any, cajero);
      expect(s.db.t.cierreCaja).toHaveLength(1);
      const medios = Object.fromEntries(s.db.t.cierreMedio.map((x: any) => [x.medio, Number(x.sistema)]));
      expect(medios).toMatchObject({ EFECTIVO: 250, YAPE: 110, TARJETA: 50 });
    });

    it('una alerta de pedido ANULADO no bloquea el cierre (solo cuentan las de pedidos vivos)', async () => {
      const { s, C, D, E, G } = await dia();
      await s.liquidar(EFECTIVO_REAL);
      for (const p of [D, E, G]) await resolver(s, p, { accion: 'CONFIRMAR', nota: 'Op ok' });
      await expect(s.cierre.cerrar({ efectivoTotal: 250 } as any, cajero)).rejects.toMatchObject({ response: { codigo: 'COBROS_POR_VERIFICAR' } });
      C.estado = 'ANULADO';
      await s.cierre.cerrar({ efectivoTotal: 250 } as any, cajero);
      expect(s.db.t.cierreCaja).toHaveLength(1);
    });

    it('cierre de caja ANTES de liquidar con alertas (deuda del repartidor): se bloquea (409), no se cierra con dinero en la calle', async () => {
      const { s } = await dia();
      await expect(s.cierre.cerrar({ efectivoTotal: 100 } as any, cajero)).rejects.toMatchObject({ status: 409 }); // COBROS_EN_CURSO / REPARTIDORES_SIN_LIQUIDAR
      expect(s.db.t.cierreCaja).toHaveLength(0);
    });

    it('Caja cambia el medio de un pedido con alerta ANTES de liquidar: la alerta pasa a REEMPLAZADA y la deuda de efectivo no cambia (150)', async () => {
      const { s, D } = await dia();
      await declarar(s, D, [['PLIN', 30], ['EFECTIVO', 20]], cajero);
      expect(alertaDe(s, D)).toBeUndefined();
      expect(s.db.t.cobroVerificacion.find((v: any) => v.pedido_id === D.id).estado).toBe('REEMPLAZADA');
      expect(await s.pendiente()).toBe(150); // la tarjeta de D nunca fue deuda de efectivo; el efectivo seguro (20) sigue igual
      await s.liquidar(EFECTIVO_REAL);
      const m = await s.montos();
      expect(m).toMatchObject({ esperadoEfectivo: 250, sistemaPlin: 30, sistemaTarjeta: 20 });
      expect(contado(m)).toBe(310);
    });

    // Caja cambia Tarjeta 30 -> Plin 30 por Pedidos DESPUÉS de liquidar: la alerta se cierra (REEMPLAZADA) y el cobro asentado se reasigna al plan nuevo.
    it('Caja cambia el medio de un pedido con alerta DESPUÉS de liquidar (Tarjeta→Plin): el cobro asentado se reasigna, sin duplicar', async () => {
      const { s, D } = await dia();
      await s.liquidar(EFECTIVO_REAL);
      await declarar(s, D, [['PLIN', 30], ['EFECTIVO', 20]], cajero);
      const m = await s.montos();
      expect(m).toMatchObject({ sistemaPlin: 30, sistemaTarjeta: 20, esperadoEfectivo: 250 });
      expect(alertaDe(s, D)).toBeUndefined();
      expect(await s.pendiente()).toBe(0); // el efectivo de D (20) ya estaba entregado
      expect(contado(m)).toBe(310);
    });

    it('el repartidor NO puede cambiar un cobro ya registrado por Caja (409) y nada cambia', async () => {
      const { s, B } = await dia();
      const antes = await foto(s);
      await expect(declarar(s, B, [['TARJETA', 50]])).rejects.toMatchObject({ status: 409, response: { codigo: 'COBRO_REGISTRADO_POR_CAJA' } });
      expect(await foto(s)).toBe(antes);
      expect(s.db.t.cobroVerificacion.filter((v: any) => v.pedido_id === B.id)).toHaveLength(0);
    });

    it('el repartidor NO puede cambiar el medio de un pedido ya liquidado (409) y las alertas quedan como estaban', async () => {
      const { s, C } = await dia();
      await s.liquidar(EFECTIVO_REAL);
      const antes = await foto(s);
      await expect(declarar(s, C, [['TARJETA', 50]])).rejects.toMatchObject({ status: 409, response: { codigo: 'COBRO_REGISTRADO_POR_CAJA' } });
      expect(await foto(s)).toBe(antes);
      expect(alertaDe(s, C)).toBeDefined();
    });

    it('dos resoluciones seguidas de la misma alerta: la 2.ª falla con 409 y no tiene efecto', async () => {
      const { s, D } = await dia();
      await s.liquidar(EFECTIVO_REAL);
      const id = String(alertaDe(s, D).id);
      await s.verificar.resolver(id, { accion: 'CORREGIR', medioReal: 'YAPE' }, cajero);
      const antes = await foto(s);
      await expect(s.verificar.resolver(id, { accion: 'CORREGIR', medioReal: 'TARJETA' }, cajero)).rejects.toMatchObject({ status: 409, response: { codigo: 'VERIFICACION_YA_RESUELTA' } });
      await expect(s.verificar.resolver(id, { accion: 'RECHAZAR' }, cajero)).rejects.toMatchObject({ response: { codigo: 'VERIFICACION_YA_RESUELTA' } });
      await expect(s.verificar.resolver(id, { accion: 'CONFIRMAR', nota: 'otra vez' }, cajero)).rejects.toMatchObject({ response: { codigo: 'VERIFICACION_YA_RESUELTA' } });
      expect(await foto(s)).toBe(antes);
      expect(s.db.t.cobroVerificacion.find((v: any) => v.id === BigInt(id)).estado).toBe('CORREGIDO');
    });

    it('alerta pendiente y el pedido se anula con devolución por tarjeta (ya liquidado): el cobro sale y «por verificar» solo conserva lo vivo', async () => {
      const { s, D } = await dia();
      await s.liquidar(EFECTIVO_REAL);
      D.estado = 'LISTO';
      await s.anulacion.resolver(D, { destinoDinero: 'DEVOLVER', devolucionMedio: 'TARJETA', devolucionMonto: 30, devolucionCodigo: 'OP1' } as any, 'Cliente no recibió', admin);
      const m = await s.montos();
      expect(cobrosVigentes(s, D)).toHaveLength(0);
      expect(m.porVerificar?.tarjeta).toBe(20); // solo E; D ya no cuenta
    });

    it('SONDA: anular con devolución por el mismo medio el mismo día NO resta dos veces del esperado digital', async () => {
      const { s, D } = await dia();
      await s.liquidar(EFECTIVO_REAL);
      await resolver(s, D, { accion: 'CONFIRMAR', nota: 'Lote 9' });
      const antes = await s.montos();
      D.estado = 'LISTO';
      await s.anulacion.resolver(D, { destinoDinero: 'DEVOLVER', devolucionMedio: 'TARJETA', devolucionMonto: 30, devolucionCodigo: 'OP2' } as any, 'Cliente no recibió', admin);
      const despues = await s.montos();
      // el cobro de 30 sale de la tarjeta; la devolución ya está en el cobro anulado, no debe volver a restarse
      expect(despues.sistemaTarjeta).toBe(antes.sistemaTarjeta - 30);
    });

    // La anulación de un pedido con alerta PENDIENTE no la cierra: sigue en la bandeja de Caja (VerificarCobroService.pendientes no filtra por estado
    // del pedido) y se podría «resolver» sobre un pedido anulado. Nadie llama a sincronizarVerificaciones/soloCerrar al anular.
    it('alerta de pedido anulado: no aparece en la bandeja de Caja', async () => {
      const { s, D } = await dia();
      await s.liquidar(EFECTIVO_REAL);
      D.estado = 'LISTO';
      await s.anulacion.resolver(D, { destinoDinero: 'DEVOLVER', devolucionMedio: 'TARJETA', devolucionMonto: 30, devolucionCodigo: 'OP1' } as any, 'Cliente no recibió', admin);
      D.estado = 'ANULADO';
      expect((await s.verificar.pendientes()).some((x: any) => x.pedidoId === String(D.id))).toBe(false);
    });

    it('pedido con alerta devuelto/anulado ANTES de liquidar: la deuda del repartidor baja de 150 a 130 (no se le cobra el efectivo de lo anulado)', async () => {
      const { s, C } = await dia();
      C.estado = 'ANULADO';
      expect(await s.pendiente()).toBe(130); // C ya no debe su efectivo seguro (20)
    });
  });
});

void Prisma;

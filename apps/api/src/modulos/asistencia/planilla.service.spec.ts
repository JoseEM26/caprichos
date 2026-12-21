jest.mock('@nestjs/jwt', () => ({ JwtService: class {} }));
import { UsuarioAutenticado } from '../acceso/acceso.tipos';
import { turnoDe } from './asistencia.calculo';
import { PlanillaService, unirSelecciones } from './planilla.service';
import { MiPlanillaController } from './planilla.controller';

// Servicio con BD en memoria mínima. Cubre reglas (congelar, consumos, ajustes), no el SQL.

const ADMIN: UsuarioAutenticado = { partyId: 1n, rol: 'ADMIN', debeCambiar: false };
const LUIS = 7n;
const d = (iso: string) => new Date(`${iso}T00:00:00Z`);
const AHORA = new Date('2026-12-05T15:00:00Z');
const NOV = new Date('2026-11-15T15:00:00Z');

type Fila = Record<string, any>;

function montar(opts: { estadoDia?: string; feriados?: Fila[]; sueldo?: Fila; vinculo?: Fila | null; cfg?: Fila; recurrentes?: Fila[]; consumosExtra?: Fila[]; contacto?: Fila | null; vigencias?: Fila[]; tarifas?: Fila[]; propinas?: any; afp?: Fila | null } = {}) {
  const sueldoFila = () => ({ party_id: LUIS, modalidad: 'MENSUAL', monto_semanal: 230.77, monto_mensual: 1000, ...opts.sueldo });
  const tarifas: Fila[] = opts.tarifas ?? [];
  const prestamos: Fila[] = [];
  const cuotas: Fila[] = [];
  const consumos: Fila[] = [
    { id: 1n, party_id: LUIS, fecha: d('2026-11-10'), pedido_id: 100n, monto: 40, pagado_en: null, pedido: { codigo: 'P-100' } },
    { id: 2n, party_id: LUIS, fecha: d('2026-11-20'), pedido_id: 101n, monto: 25.5, pagado_en: null, pedido: { codigo: 'P-101' } },
    ...(opts.consumosExtra ?? []),
  ];
  const periodos: Fila[] = [];
  const extrasAprob: Fila[] = [];
  const quitadas: Fila[] = [];
  const selecciones: Fila[] = [];
  const vigencias: Fila[] = opts.vigencias ?? [];
  const ajustes: Fila[] = [];
  const vacaciones: Fila[] = [];
  let id = 1n;
  // 10 jornadas de 5 h programadas = 50 h; trabaja 30 h (6 jornadas)
  const dias = Array.from({ length: 30 }, (_, i) => {
    const jornada = `2026-11-${String(i + 1).padStart(2, '0')}`;
    if (i >= 10) return { jornada, estado: 'DESCANSO', turno: null, marcas: [] };
    const trabajo = i < 6;
    return {
      jornada,
      estado: trabajo ? 'CUMPLIO' : (i === 6 && opts.estadoDia) || 'FALTA',
      turno: turnoDe(780, 1080),
      marcas: trabajo ? [{ tipo: 'ENTRADA', minutos: 780, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1080, estado: 'VALIDA' }] : [],
    };
  });
  const prisma: any = {
    userAccount: { findUnique: async () => ({ party_id: LUIS, rol: 'MOZO' }), findMany: async () => [{ party_id: LUIS }] },
    sueldoPersonal: {
      findUnique: async () => sueldoFila(),
      findMany: async () => [sueldoFila()],
      upsert: async () => ({}),
    },
    sueldoAfp: { findUnique: async () => opts.afp ?? null },
    sueldoVigencia: {
      findMany: async ({ orderBy }: any = {}) => vigencias.slice().sort((a, b) => (a.vigente_desde.getTime() - b.vigente_desde.getTime()) * (orderBy?.vigente_desde === 'desc' ? -1 : 1)),
      create: async ({ data }: any) => { vigencias.push({ ...data, creado_en: AHORA }); return data; },
      upsert: async ({ where, create, update }: any) => {
        const f = vigencias.find((v) => v.vigente_desde.getTime() === where.party_id_vigente_desde.vigente_desde.getTime());
        if (f) Object.assign(f, update); else vigencias.push({ ...create });
        return {};
      },
    },
    person: { findUnique: async () => ({ nombres: 'Luis', apellidos: 'Pérez' }), findMany: async () => [{ party_id: LUIS, nombres: 'Luis', apellidos: 'Pérez' }] },
    contactMechanism: { findFirst: async () => opts.contacto ?? null },
    planillaExtraAprobada: {
      findMany: async () => extrasAprob,
      upsert: async ({ create }: any) => { extrasAprob.push({ aprobado_en: AHORA, ...create }); return create; },
      deleteMany: async ({ where }: any) => {
        for (let i = extrasAprob.length - 1; i >= 0; i--) if (extrasAprob[i].party_id === where.party_id && extrasAprob[i].jornada.getTime() === where.jornada.getTime()) extrasAprob.splice(i, 1);
        return {};
      },
    },
    planillaExtraQuitada: {
      findMany: async ({ where }: any) => quitadas.filter((q) => q.party_id === where.party_id && q.jornada >= where.jornada.gte && q.jornada <= where.jornada.lte),
      upsert: async ({ where, create }: any) => {
        const w = where.party_id_jornada;
        if (!quitadas.some((q) => q.party_id === w.party_id && q.jornada.getTime() === w.jornada.getTime())) quitadas.push({ id: id++, quitado_en: AHORA, ...create });
        return create;
      },
      deleteMany: async ({ where }: any) => {
        const antes = quitadas.length;
        for (let i = quitadas.length - 1; i >= 0; i--) {
          const q = quitadas[i];
          if (q.party_id === where.party_id && q.jornada.getTime() === where.jornada.getTime()) quitadas.splice(i, 1);
        }
        return { count: antes - quitadas.length };
      },
    },
    planillaSeleccion: {
      findMany: async ({ where }: any = {}) => selecciones.filter((s) => s.party_id === where.party_id && s.periodo_desde.getTime() === where.periodo_desde.getTime()),
      upsert: async ({ where, create }: any) => {
        const w = where.party_id_periodo_desde_tipo_ref_id;
        const ex = selecciones.find((s) => s.party_id === w.party_id && s.periodo_desde.getTime() === w.periodo_desde.getTime() && s.tipo === w.tipo && s.ref_id === w.ref_id);
        if (ex) return ex;
        selecciones.push({ ...create });
        return create;
      },
      deleteMany: async ({ where }: any) => {
        const antes = selecciones.length;
        for (let i = selecciones.length - 1; i >= 0; i--) {
          const s = selecciones[i];
          if (s.party_id === where.party_id && s.periodo_desde.getTime() === where.periodo_desde.getTime() && s.tipo === where.tipo && s.ref_id === where.ref_id) selecciones.splice(i, 1);
        }
        return { count: antes - selecciones.length };
      },
    },
    feriado: { findMany: async () => opts.feriados ?? [] },
    vinculoPersonal: { findMany: async () => (opts.vinculo ? [opts.vinculo] : []) },
    descuentoRecurrentePersonal: { findMany: async () => opts.recurrentes ?? [] },
    tarifaEspecialPersona: {
      findMany: async ({ where }: any = {}) => tarifas.filter((t) => (where?.party_id === undefined || t.party_id === where.party_id) && (where?.activa === undefined || t.activa === where.activa) && (!where?.id || t.id !== where.id.not)),
      findUnique: async ({ where }: any) => tarifas.find((t) => t.id === where.id) ?? null,
      create: async ({ data }: any) => { const f = { id: id++, activa: true, nota: null, ...data }; tarifas.push(f); return f; },
      update: async ({ where, data }: any) => Object.assign(tarifas.find((t) => t.id === where.id)!, data),
    },
    prestamoPersonal: {
      findMany: async () => prestamos.filter((p) => p.estado === 'ACTIVO').map((p) => ({ ...p, cuotas: cuotas.filter((c) => c.prestamo_id === p.id) })),
      updateMany: async ({ where, data }: any) => {
        const sel = prestamos.filter((p) => (where.id.in ? where.id.in.includes(p.id) : p.id === where.id) && (!where.estado || p.estado === where.estado));
        sel.forEach((p) => Object.assign(p, data));
        return { count: sel.length };
      },
    },
    prestamoCuota: {
      update: async ({ where, data }: any) => Object.assign(cuotas.find((c) => c.id === where.id)!, data),
      findMany: async ({ where }: any) =>
        cuotas.filter((c) => (where.planilla_periodo_id === undefined || c.planilla_periodo_id === where.planilla_periodo_id) && (where.prestamo_id === undefined || c.prestamo_id === where.prestamo_id) && (where.reprogramada_de === undefined || where.reprogramada_de.in.includes(c.reprogramada_de))).sort((a, b) => b.numero - a.numero),
      create: async ({ data }: any) => { const f = { id: id++, estado: 'PENDIENTE', reprogramada_de: null, periodo_hasta: null, planilla_periodo_id: null, ...data }; cuotas.push(f); return f; },
      count: async ({ where }: any) => cuotas.filter((c) => c.prestamo_id === where.prestamo_id && c.estado === where.estado).length,
      deleteMany: async ({ where }: any) => { for (const i of where.id.in) cuotas.splice(cuotas.findIndex((c) => c.id === i), 1); return {}; },
      updateMany: async ({ where, data }: any) => { cuotas.filter((c) => c.planilla_periodo_id === where.planilla_periodo_id).forEach((c) => Object.assign(c, data)); return {}; },
    },
    vacacionMovimiento: { findMany: async () => vacaciones },
    planillaAjuste: {
      findMany: async () => ajustes,
      findUnique: async ({ where }: any) => ajustes.find((a) => a.id === where.id) ?? null,
      create: async ({ data }: any) => { const f = { id: id++, creado_en: AHORA, anulado_en: null, ...data }; ajustes.push(f); return f; },
      update: async ({ where, data }: any) => Object.assign(ajustes.find((a) => a.id === where.id)!, data),
    },
    consumoPersonal: {
      findMany: async ({ where }: any = {}) => consumos.filter((c) => !c.pagado_en && (!where?.fecha?.lte || c.fecha <= where.fecha.lte)),
      updateMany: async ({ where, data }: any) => {
        const sel = consumos.filter((c) => where.id.in.includes(c.id) && (where.pagado_en === null ? !c.pagado_en : true) && (!where.pago_modo || c.pago_modo === where.pago_modo));
        sel.forEach((c) => Object.assign(c, data));
        return { count: sel.length };
      },
    },
    planillaPeriodo: {
      findFirst: async ({ where }: any) => (!where.desde && !where.hasta
        ? periodos.filter((p) => p.estado === 'PAGADO' && p.party_id === where.party_id).sort((a, b) => b.hasta.getTime() - a.hasta.getTime())[0] ?? null
        : null) ?? periodos.find((p) => p.estado === 'PAGADO' && p.party_id === where.party_id && (where.desde?.lte ? p.desde <= where.desde.lte && p.hasta >= where.hasta.gte : where.desde ? p.desde.getTime() === where.desde.getTime() : p.hasta >= where.hasta.gte)) ?? null,
      findUnique: async ({ where }: any) => periodos.find((p) => p.id === where.id) ?? null,
      create: async ({ data }: any) => { const f = { id: id++, estado: 'PAGADO', pagado_en: AHORA, ...data }; periodos.push(f); return f; },
      update: async ({ where, data }: any) => Object.assign(periodos.find((p) => p.id === where.id)!, data),
    },
    $transaction: async (cb: any) => cb(prisma),
  };
  const asistencia: any = {
    diasDePersona: jest.fn(async () => ({ dias, cfg: { toleranciaMin: 5, ...opts.cfg } })),
    obtenerConfig: async () => ({ toleranciaMin: 5, tardanzaPenalidadPct: 100, multiplicadorExtra: 1.25, ...opts.cfg }),
  };
  const auditoria: any = { registrar: jest.fn(async () => undefined) };
  const poner = (p: Fila, montos: number[]) => {
    prestamos.push(p);
    montos.forEach((m, i) => cuotas.push({ id: id++, prestamo_id: p.id, numero: i + 1, monto: m, estado: 'PENDIENTE', reprogramada_de: null, periodo_hasta: null, planilla_periodo_id: null }));
  };
  return { svc: new PlanillaService(prisma, asistencia, auditoria, opts.propinas), consumos, periodos, vigencias, auditoria, ajustes, vacaciones, prestamos, cuotas, poner, dias, selecciones, tarifas, quitadas, extrasAprob };
}

describe('PlanillaService', () => {
  it('obtenerSueldo sugiere el celular activo normalizado a 9 dígitos y lo omite si no hay', async () => {
    const con = montar({ contacto: { valor: '+51 987-654-123' } });
    expect(await con.svc.obtenerSueldo(7)).toMatchObject({ celularUsuario: '987654123' });
    const sin = await montar().svc.obtenerSueldo(7);
    expect('celularUsuario' in sin).toBe(false);
  });

  it('calcula el ejemplo del dueño: 1000 mensual, 50 h programadas, 30 h trabajadas = 600 y resta consumos', async () => {
    const { svc } = montar();
    const r = await svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.resumen).toEqual({ programadasH: 50, trabajadasH: 30 });
    expect(r.resultado.ganado).toBe(600);
    expect(r.resultado.consumosCobrados).toBe(65.5);
    expect(r.resultado.neto).toBe(534.5);
    expect(r.periodo).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
  });

  it('AFP asignada (mensual): descuenta aporte + seguro sobre lo ganado + asignación familiar prorrateada y el detalle cierra con el neto', async () => {
    const tasa = { codigo: 'HABITAT', nombre: 'AFP Habitat', aporte: 0.1, comision_flujo: 0.0147, comision_mixta: 0, prima: 0.0137 };
    const { svc } = montar({ afp: { party_id: LUIS, afp_codigo: 'HABITAT', comision_tipo: 'MIXTA', asignacion_familiar: 100, af_prorratear: true, pct_aporte: null, pct_prima: null, pct_comision: null, sis_pct: 0, tasa } });
    const r: any = await svc.detalle(7, '2026-11-15', [], AHORA);
    // ganado 600 → proporción 0.6 → AF 60 → base 660: aporte 66 + seguro 9.04
    expect(r.afp).toMatchObject({ asegurable: 660, aporte: 66, prima: 9.04, comision: 0, total: 75.04 });
    expect(r.resultado.neto).toBe(459.46);
    expect(r.desglose.some((x: any) => x.concepto === 'Descuento AFP Habitat' && x.monto === 75.04)).toBe(true);
    expect(Math.round(r.movimientos.reduce((a: number, m: any) => a + m.monto, 0) * 100) / 100).toBe(459.46);
  });

  it('Mi planilla: el descuento AFP aparece en la lista de descuentos y suma con el resto hasta el neto', async () => {
    const tasa = { codigo: 'HABITAT', nombre: 'AFP Habitat', aporte: 0.1, comision_flujo: 0.0147, comision_mixta: 0, prima: 0.0137 };
    const { svc } = montar({ afp: { party_id: LUIS, afp_codigo: 'HABITAT', comision_tipo: 'MIXTA', asignacion_familiar: 100, af_prorratear: true, pct_aporte: null, pct_prima: null, pct_comision: null, sis_pct: 0, tasa } });
    const mi: any = await svc.miPlanilla(LUIS, '2026-11-15', AHORA);
    const afp = mi.descuentos.find((x: any) => x.etiqueta === 'AFP');
    expect(afp).toMatchObject({ monto: 75.04 });
    expect(afp.concepto).toContain('aporte S/ 66.00');
    const total = mi.descuentos.reduce((a: number, x: any) => a + x.monto, 0);
    expect(Math.round((mi.resumen.seSuma - total) * 100) / 100).toBe(mi.neto);
  });

  it('sin AFP asignada no hay descuento ni campo afp', async () => {
    const { svc } = montar();
    const r: any = await svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.afp).toBeNull();
    expect(r.resultado.neto).toBe(534.5);
  });

  it('vacación tomada paga la jornada programada normal (no es falta) y la pagada suma una línea', async () => {
    const { svc, vacaciones } = montar();
    // 11 al 12: eran faltas (índices 10 y 11 del mes... los días 7 al 10 son FALTA con turno)
    vacaciones.push({ id: 1n, tipo: 'TOMADAS', fecha_desde: d('2026-11-07'), fecha_hasta: d('2026-11-08'), dias: 2, monto: null });
    vacaciones.push({ id: 2n, tipo: 'PAGADAS', fecha_desde: d('2026-11-15'), fecha_hasta: d('2026-11-15'), dias: 1, monto: 50 });
    const r = await svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.vacaciones.diasTomados).toBe(2);
    expect(r.dias.filter((x: any) => x.estado === 'VACACIONES')).toHaveLength(2);
    // 1000 / 50 h = 20 por hora; 6 jornadas de 5 h + 2 de vacación = 40 h = 800, + 50 de vacaciones pagadas
    expect(r.resultado.pagoVacaciones).toBe(50);
    expect(r.resultado.ganado).toBe(850);
  });

  it('un consumo que pasa al siguiente período no se resta', async () => {
    const { svc } = montar();
    const r = await svc.detalle(7, '2026-11-15', ['2'], AHORA);
    expect(r.resultado.consumosCobrados).toBe(40);
    expect(r.resultado.consumosPendientes).toBe(25.5);
  });

  it('adelantos y descuentos se restan; anulado deja de restar y se conserva', async () => {
    const { svc, ajustes } = montar();
    await svc.crearAjuste('ADELANTO', { partyId: 7, fecha: '2026-11-12', monto: 100, motivo: 'Adelanto quincena' }, ADMIN);
    await svc.crearAjuste('DESCUENTO', { partyId: 7, fecha: '2026-11-13', monto: 30, motivo: 'Vaso roto' }, ADMIN);
    let r = await svc.detalle(7, '2026-11-15', ['1', '2'], AHORA);
    expect(r.resultado.neto).toBe(470);
    await svc.anularAjuste(Number(ajustes[1].id), 'Lo pagó él mismo', ADMIN);
    r = await svc.detalle(7, '2026-11-15', ['1', '2'], AHORA);
    expect(r.resultado.neto).toBe(500);
    expect(r.ajustes).toHaveLength(2);
    expect(r.ajustes[1]).toMatchObject({ anulado: true });
  });

  it('pagar congela: deja los consumos cobrados como PLANILLA sin caja y no recalcula', async () => {
    const { svc, consumos, periodos, auditoria } = montar();
    const r = await svc.pagar(7, '2026-11-15', ['2'], ADMIN, undefined, AHORA);
    expect(r.neto).toBe(560);
    expect(consumos[0]).toMatchObject({ pago_modo: 'PLANILLA', pago_medio: 'PLANILLA' });
    expect(consumos[0].movimiento_caja_id).toBeUndefined();
    expect(consumos[1].pagado_en).toBeNull(); // pasó al siguiente período
    expect(periodos).toHaveLength(1);
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ accion: 'PAGAR_PLANILLA' }), expect.anything());

    const congelado = await svc.detalle(7, '2026-11-20', [], AHORA);
    expect(congelado.estado).toBe('PAGADO');
    expect(congelado.resultado.neto).toBe(560);
    await expect(svc.pagar(7, '2026-11-15', [], ADMIN, undefined, AHORA)).rejects.toMatchObject({ response: { codigo: 'YA_PAGADO' } });
  });

  it('un período pagado no admite adelantos, descuentos ni extras hasta reabrirlo', async () => {
    const { svc } = montar();
    await svc.pagar(7, '2026-11-15', [], ADMIN, undefined, AHORA);
    await expect(svc.crearAjuste('ADELANTO', { partyId: 7, fecha: '2026-11-12', monto: 10, motivo: 'Tarde' }, ADMIN)).rejects.toMatchObject({ response: { codigo: 'PERIODO_PAGADO' } });
    await expect(svc.aprobarExtra(7, '2026-11-12', true, ADMIN)).rejects.toMatchObject({ response: { codigo: 'PERIODO_PAGADO' } });
  });

  it('reabrir exige motivo, devuelve los consumos a pendientes y deja auditoría', async () => {
    const { svc, consumos, periodos, auditoria } = montar();
    const { periodoId } = await svc.pagar(7, '2026-11-15', [], ADMIN, undefined, AHORA);
    await expect(svc.reabrir(periodoId, 'corto', ADMIN)).rejects.toMatchObject({ response: { codigo: 'MOTIVO_REQUERIDO' } });
    await svc.reabrir(periodoId, 'Faltaba un descuento por producto roto', ADMIN);
    expect(periodos[0]).toMatchObject({ estado: 'REABIERTO', reabierto_motivo: 'Faltaba un descuento por producto roto' });
    expect(consumos.every((c) => c.pagado_en === null)).toBe(true);
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ accion: 'REABRIR_PLANILLA' }), expect.anything());
    const r = await svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.estado).toBe('ABIERTO');
  });

  it('propinas: la línea suma al neto, al pagar registra los días y reabrir los libera; Mi planilla las muestra por día', async () => {
    const linea = { fecha: '2026-11-03', totalLocal: 10, horas: 8, horasTotales: 20, porcentaje: 40, monto: 4, pendiente: false };
    const propinas = {
      dePersona: jest.fn(async () => ({ total: 4, lineas: [linea] })),
      registrarPago: jest.fn(async () => undefined),
      liberarPago: jest.fn(async () => undefined),
    };
    const { svc } = montar({ propinas });
    const abierto = await svc.detalle(7, '2026-11-15', [], AHORA);
    expect(abierto.resultado.neto).toBe(538.5); // 534.5 sin propinas + 4 de propinas
    expect(abierto.propinas.lineas).toEqual([linea]);
    expect(abierto.movimientos.find((m: any) => m.concepto === 'Propinas')).toMatchObject({ fecha: '2026-11-03', monto: 4 });
    const { periodoId } = await svc.pagar(7, '2026-11-15', [], ADMIN, undefined, AHORA);
    expect(propinas.registrarPago).toHaveBeenCalledWith(expect.anything(), 7n, expect.anything(), { desde: '2026-11-01', hasta: '2026-11-30' }, [linea]);
    const mi = await svc.miPlanilla(7n, '2026-11-15', AHORA);
    expect(mi).toMatchObject({ propinas: { total: 4, lineas: [linea] }, ganado: { bonos: 0 } });
    await svc.reabrir(periodoId, 'Revisar las propinas del lunes', ADMIN);
    expect(propinas.liberarPago).toHaveBeenCalledWith(expect.anything(), expect.anything());
  });

  it('no se paga con jornadas incompletas o por revisar', async () => {
    const { svc, periodos } = montar({ estadoDia: 'INCOMPLETO' });
    await expect(svc.pagar(7, '2026-11-15', [], ADMIN, undefined, AHORA)).rejects.toMatchObject({ response: { codigo: 'JORNADAS_PENDIENTES' } });
    expect(periodos).toHaveLength(0);
  });

  it('feriado activo: 5 h del 02/11 se pagan ×2 (+100), el valor hora no cambia y Mi ganado lo marca', async () => {
    const { svc } = montar({ feriados: [{ fecha: d('2026-11-02'), nombre: 'Día de prueba', recargo: 2 }] });
    const r = await svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.resultado.valorHora).toBe(20);
    expect(r.resultado.ganado).toBe(700);
    expect(r.dias.find((x: any) => x.jornada === '2026-11-02')).toMatchObject({ feriado: 'Día de prueba', recargo: 2, ganado: 200 });
    const g: any = await svc.miGanado(LUIS, NOV);
    expect(g).toMatchObject({ conSueldo: true, estado: 'ESTIMADO', acumulado: 700, neto: null });
    expect(g.dias.find((x: any) => x.jornada === '2026-11-02')).toEqual({ jornada: '2026-11-02', trabajadaH: 5, ganado: 200, feriado: 'Día de prueba', recargo: 2, tarifaEspecial: null });
    expect(JSON.stringify(g)).not.toMatch(/consumo|ajuste|descuento|adelanto/i);
  });

  it('Mi ganado pagado devuelve el neto congelado y un feriado nuevo no recalcula', async () => {
    const m = montar();
    await m.svc.pagar(7, '2026-11-15', [], ADMIN, undefined, AHORA);
    const g: any = await m.svc.miGanado(LUIS, NOV);
    expect(g).toMatchObject({ estado: 'PAGADO', acumulado: 600, neto: 534.5 });
  });

  it('Mi ganado sin sueldo no es error', async () => {
    const m = montar();
    (m.svc as any).prisma.sueldoPersonal.findUnique = async () => null;
    expect(await m.svc.miGanado(LUIS, NOV)).toEqual({ conSueldo: false });
  });

  it('Mi resumen no lleva dinero', async () => {
    const { svc } = montar();
    const r = await svc.miResumen(LUIS, AHORA);
    expect(r).toMatchObject({ programadasH: 50, trabajadasH: 30 });
    expect(JSON.stringify(r)).not.toMatch(/sueldo|ganado|neto|monto/i);
  });

  // --- Planilla estilo Excel ---------------------------------------------------------------------------------------

  const sinConsumos = ['1', '2'];

  it('DIAS_HORAS: 1000 ÷ 24 ÷ 9 por hora, sin tope por el sueldo; 30 h = 138.89', async () => {
    const { svc } = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS' }, cfg: { multiplicadorExtra: 1.25 } });
    const r = await svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(r.resultado.valorHora).toBe(4.63);
    expect(r.resultado.ganado).toBe(138.89);
    expect(r.excel).toMatchObject({ pagoPorDia: 41.67, horasLaboradas: 30, minutosLaborados: 0, total: 138.89, diferencia: 138.89 });
  });

  it('DIAS_HORAS por persona: días 26 y horas 8 propios', async () => {
    const { svc } = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS', dias_mes: 26, horas_dia: 8 } });
    const r = await svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(r.resultado.ganado).toBe(144.23); // 30 h × 1000/26/8
  });

  it('TARIFA_HORA: 15 por hora sin sueldo mensual; 30 h = 450', async () => {
    const { svc } = montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 15, monto_mensual: 0, monto_semanal: 0 } });
    const r = await svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(r.resultado.ganado).toBe(450);
    expect(r.excel.pagoPorDia).toBeNull();
  });

  it('la hora extra aprobada se paga ×1.25 en DIAS_HORAS y ×1 en PROGRAMADAS', async () => {
    for (const [metodo, esperado] of [['DIAS_HORAS', 6.94], ['PROGRAMADAS', 5]] as const) {
      const m = montar({ sueldo: { metodo_valor_hora: metodo, monto_mensual: 1500 }, cfg: { multiplicadorExtra: 1.25 } });
      m.dias[0].marcas = [{ tipo: 'ENTRADA', minutos: 780, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1140, estado: 'VALIDA' }]; // 1 h extra
      (m.svc as any).prisma.planillaExtraAprobada.findMany = async () => [{ jornada: d('2026-11-01'), aprobado_por: 1n, aprobado_en: AHORA }];
      const r = await m.svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
      if (metodo === 'DIAS_HORAS') expect(r.resultado.pagoExtra).toBe(8.68); // 1500/24/9 × 1.25
      else expect(r.resultado.pagoExtra).toBe(esperado === 5 ? r.resultado.valorHora : 0);
    }
  });

  it('tercerizado (contrato temporal): sin feriado ×2 ni vacaciones', async () => {
    const m = montar({ vinculo: { tipo: 'CONTRATO_TEMPORAL', fecha_ingreso: d('2026-01-01'), fecha_fin: null }, feriados: [{ fecha: d('2026-11-02'), nombre: 'Día de prueba', recargo: 2 }] });
    m.vacaciones.push({ id: 1n, tipo: 'TOMADAS', fecha_desde: d('2026-11-07'), fecha_hasta: d('2026-11-08'), dias: 2, monto: null });
    const r = await m.svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(r.tercerizado).toBe(true);
    expect(r.resultado.ganado).toBe(600); // ni +100 de feriado ni días de vacación
    expect(r.vacaciones.diasTomados).toBe(0);
  });

  it('descuentos y bonos personalizados: porcentaje, única vez, vigencia y bono que suma al neto', async () => {
    const rec = [
      { id: 11n, tipo: 'OTRO', nombre: 'Uniforme', monto: 50, periodicidad: 'UNICA', signo: 'DESCUENTO', valor_tipo: 'MONTO', desde: d('2026-11-12'), hasta: null, activo: true },
      { id: 12n, tipo: 'OTRO', nombre: 'Seguro', monto: 5, periodicidad: 'MENSUAL', signo: 'DESCUENTO', valor_tipo: 'PORCENTAJE', desde: d('2026-10-01'), hasta: null, activo: true },
      { id: 13n, tipo: 'OTRO', nombre: 'Movilidad', monto: 30, periodicidad: 'MENSUAL', signo: 'BONO', valor_tipo: 'MONTO', desde: d('2026-10-01'), hasta: null, activo: true },
      { id: 14n, tipo: 'OTRO', nombre: 'Vencido', monto: 99, periodicidad: 'MENSUAL', signo: 'DESCUENTO', valor_tipo: 'MONTO', desde: d('2026-01-01'), hasta: d('2026-10-31'), activo: true },
    ];
    const m = montar({ recurrentes: rec });
    const r = await m.svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(r.recurrentes.map((x: any) => [x.nombre, x.monto])).toEqual([['Uniforme', 50], ['Seguro', 50], ['Movilidad', 30]]); // 5 % de 1000; «Vencido» no aplica
    expect(r.resultado.descuentos).toBe(100);
    expect(r.resultado.adicional).toBe(30);
    expect(r.resultado.netoAPagar).toBe(600 + 30 - 100);
    // la única vez no se repite en otro período
    const otro = await m.svc.detalle(7, '2026-12-15', sinConsumos, AHORA);
    expect(otro.recurrentes.map((x: any) => x.nombre)).toEqual(['Seguro', 'Movilidad']);
  });

  it('Netflix semanal ×1 y mensual ×4, con casilla para omitirlo, etiquetado', async () => {
    const rec = [{ id: 5n, tipo: 'NETFLIX', nombre: 'Netflix', monto: 1.64 }];
    const m = montar({ recurrentes: rec });
    let r = await m.svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(r.resultado.descuentosPorCategoria).toEqual({ NETFLIX: 6.56 });
    expect(r.recurrentes).toEqual([expect.objectContaining({ monto: 6.56, cobrar: true })]);
    r = await m.svc.detalle(7, '2026-11-15', sinConsumos, AHORA, { recurrentes: ['5'] });
    expect(r.resultado.descuentosPorCategoria).toEqual({});
    const sem = montar({ recurrentes: rec, sueldo: { modalidad: 'SEMANAL' } });
    r = await sem.svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(r.resultado.descuentos).toBe(1.64);
  });

  it('descuentos manuales con etiqueta se agrupan por categoría y el bono suma al neto', async () => {
    const { svc } = montar();
    await svc.crearAjuste('DESCUENTO', { partyId: 7, fecha: '2026-11-12', monto: 10, motivo: 'Vaso roto', categoria: 'DANO' }, ADMIN);
    await svc.crearAjuste('DESCUENTO', { partyId: 7, fecha: '2026-11-13', monto: 5, motivo: 'Merma de torta', categoria: 'MERMA' }, ADMIN);
    await svc.crearAjuste('DESCUENTO', { partyId: 7, fecha: '2026-11-14', monto: 2, motivo: 'Otro', categoria: 'MERMA' }, ADMIN);
    await svc.crearAjuste('BONO', { partyId: 7, fecha: '2026-11-14', monto: 20, motivo: 'Premio de puntualidad' }, ADMIN);
    await expect(svc.crearAjuste('DESCUENTO', { partyId: 7, fecha: '2026-11-14', monto: 2, motivo: 'x y z', categoria: 'RARA' }, ADMIN)).rejects.toMatchObject({ response: { codigo: 'CATEGORIA_INVALIDA' } });
    const r = await svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(r.resultado.descuentosPorCategoria).toEqual({ DANO: 10, MERMA: 7 });
    expect(r.resultado.adicional).toBe(20);
    expect(r.excel).toMatchObject({ netoAPagar: 603, diferencia: 603, adicional: 20 });
  });

  it('préstamo: la cuota entra como descuento etiquetado; omitirla recorre el plan; pagar descuenta y reabrir devuelve', async () => {
    const m = montar();
    m.poner({ id: 90n, party_id: LUIS, monto: 300, num_cuotas: 3, periodicidad: 'MENSUAL', fecha_inicio: d('2026-11-01'), estado: 'ACTIVO', motivo: null }, [100, 100, 100]);
    const r = await m.svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(r.cuotas).toEqual([expect.objectContaining({ numero: 1, monto: 100, numCuotas: 3, cobrar: true })]);
    expect(r.resultado.descuentosPorCategoria).toEqual({ PRESTAMO: 100 });
    expect(r.resultado.neto).toBe(500);

    // omitir la cuota en este pago: no se descuenta y el plan se recorre
    const idCuota = r.cuotas[0].id;
    const pagoOmitido = await m.svc.pagar(7, '2026-11-15', sinConsumos, ADMIN, undefined, AHORA, { cuotas: [idCuota] });
    expect(pagoOmitido.neto).toBe(600);
    expect(m.cuotas.map((c) => c.estado)).toEqual(['OMITIDA', 'PENDIENTE', 'PENDIENTE', 'PENDIENTE']);
    expect(m.cuotas[3]).toMatchObject({ numero: 4, reprogramada_de: m.cuotas[0].id });
    await m.svc.reabrir(pagoOmitido.periodoId, 'Se omitió por error la cuota', ADMIN);
    expect(m.cuotas.map((c) => c.estado)).toEqual(['PENDIENTE', 'PENDIENTE', 'PENDIENTE']);

    // pagar con la cuota: DESCONTADA; al reabrir vuelve a PENDIENTE
    const pago = await m.svc.pagar(7, '2026-11-15', sinConsumos, ADMIN, undefined, AHORA);
    expect(pago.neto).toBe(500);
    expect(m.cuotas[0]).toMatchObject({ estado: 'DESCONTADA', planilla_periodo_id: BigInt(pago.periodoId) });
    expect(m.prestamos[0].estado).toBe('ACTIVO');
    await m.svc.reabrir(pago.periodoId, 'Corrección del descuento', ADMIN);
    expect(m.cuotas[0].estado).toBe('PENDIENTE');
  });

  it('préstamo con la última cuota pagada queda SALDADO y vuelve a ACTIVO al reabrir', async () => {
    const m = montar();
    m.poner({ id: 91n, party_id: LUIS, monto: 50, num_cuotas: 1, periodicidad: 'SEMANAL', fecha_inicio: d('2026-11-01'), estado: 'ACTIVO', motivo: null }, [50]);
    const pago = await m.svc.pagar(7, '2026-11-15', sinConsumos, ADMIN, undefined, AHORA);
    expect(m.prestamos[0].estado).toBe('SALDADO');
    await m.svc.reabrir(pago.periodoId, 'Revisar el saldado', ADMIN);
    expect(m.prestamos[0].estado).toBe('ACTIVO');
  });

  it('guardar sueldo: persona nueva queda en DIAS_HORAS y el celular nunca va a la auditoría', async () => {
    const m = montar();
    const upsert = jest.fn(async () => ({}));
    (m.svc as any).prisma.sueldoPersonal.findUnique = async () => null;
    (m.svc as any).prisma.sueldoPersonal.upsert = upsert;
    const r = await m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1500, pagoCelular: '999 000 111', pagoMedio: 'YAPE' }, ADMIN);
    expect(r.metodo).toBe('DIAS_HORAS');
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ pago_celular: '999000111', pago_medio: 'YAPE' }) }));
    expect(JSON.stringify(m.auditoria.registrar.mock.calls, (_k, v) => (typeof v === 'bigint' ? String(v) : v))).not.toContain('999000111');
  });
});

describe('penalidad por tardanza en la planilla', () => {
  const tarde = (m: ReturnType<typeof montar>, min: number, i = 0) => {
    m.dias[i] = { ...m.dias[i], estado: 'TARDANZA', marcas: [{ tipo: 'ENTRADA', minutos: 780 + min, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1080, estado: 'VALIDA' }] } as any;
  };
  it('60 min tarde con S/20/h: no se pagan S/20 y se descuentan S/20 de penalidad (por defecto 100 %)', async () => {
    const m = montar();
    tarde(m, 60);
    const r = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.resultado.pagoTrabajado).toBe(580); // 600 − 20 del tiempo no pagado
    expect(r.resultado.penalidadTardanza).toBe(20);
    expect(r.resultado.penalidadTardanzaDetalle).toEqual([{ fecha: '2026-11-01', minutos: 60, monto: 20 }]);
    expect(r.excel.penalidadTardanza).toBe(20);
    expect(r.resultado.consumosCobrados).toBe(65.5);
    expect(r.resultado.neto).toBe(494.5); // 580 − 20 − 65,5
    expect(r.penalidadTardanzaPct).toBe(100);
    expect(r).not.toHaveProperty('pctTardanza');
  });
  it('factor 0 = sin penalidad y 200 = el doble; dentro de la tolerancia no hay', async () => {
    const cero = montar({ cfg: { tardanzaPenalidadPct: 0 } });
    tarde(cero, 60);
    expect((await cero.svc.detalle(7, '2026-11-15', [], AHORA)).resultado.penalidadTardanza).toBe(0);
    const doble = montar({ cfg: { tardanzaPenalidadPct: 200 } });
    tarde(doble, 30);
    expect((await doble.svc.detalle(7, '2026-11-15', [], AHORA)).resultado.penalidadTardanza).toBe(20); // 30 min × 20/60 × 2
    const toler = montar();
    tarde(toler, 5);
    expect((await toler.svc.detalle(7, '2026-11-15', [], AHORA)).resultado.penalidadTardanza).toBe(0);
  });
  it('contrato temporal: el tiempo tarde no se paga pero no lleva penalidad', async () => {
    const m = montar({ vinculo: { party_id: LUIS, tipo: 'CONTRATO_TEMPORAL', vigente_hasta: null } });
    tarde(m, 60);
    const r = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.resultado.penalidadTardanza).toBe(0);
    expect(r.resultado.pagoTrabajado).toBe(580);
  });
  it('tarifa fija por hora: la penalidad usa esa tarifa', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 30 } });
    tarde(m, 60);
    expect((await m.svc.detalle(7, '2026-11-15', [], AHORA)).resultado.penalidadTardanza).toBe(30);
  });
});

describe('mi planilla (el trabajador ve solo lo suyo)', () => {
  it('devuelve el contrato con horas extra aprobadas y pendientes, penalidad, préstamo con interés y servicios', async () => {
    const m = montar({ recurrentes: [{ id: 5n, party_id: LUIS, tipo: 'NETFLIX', nombre: 'Netflix', monto: 1.64, periodicidad: 'SEMANAL', activo: true }] });
    m.dias[0] = { ...m.dias[0], estado: 'TARDANZA', marcas: [{ tipo: 'ENTRADA', minutos: 840, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1080, estado: 'VALIDA' }] } as any;
    m.dias[1] = { ...m.dias[1], estado: 'SALIO_DESPUES', marcas: [{ tipo: 'ENTRADA', minutos: 780, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1140, estado: 'VALIDA' }] } as any; // 60 min extra
    m.dias[2] = { ...m.dias[2], estado: 'SALIO_DESPUES', marcas: [{ tipo: 'ENTRADA', minutos: 780, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1110, estado: 'VALIDA' }] } as any; // 30 min extra
    (m.svc as any).prisma.planillaExtraAprobada.findMany = async () => [{ jornada: d('2026-11-02'), aprobado_por: 1n, aprobado_en: AHORA }];
    m.poner({ id: 91n, party_id: LUIS, monto: 100, num_cuotas: 2, periodicidad: 'MENSUAL', fecha_inicio: d('2026-11-01'), estado: 'ACTIVO', motivo: 'nota interna', monto_cuota: 60, interes_pct_mensual: 10, interes_monto: 20 }, [60, 60]);
    m.ajustes.push({ id: 31n, party_id: LUIS, tipo: 'ADELANTO', fecha: d('2026-11-05'), monto: 50, motivo: 'Adelanto', categoria: null, anulado_en: null, creado_en: AHORA });
    const r: any = await m.svc.miPlanilla(LUIS, '2026-11-15', AHORA);
    expect(r.periodo).toEqual({ desde: '2026-11-01', hasta: '2026-11-30', tipo: 'MENSUAL' });
    expect(r.base).toEqual({ sueldo: 1000, tarifaHora: null, valorHora: 20 });
    expect(r.horas).toMatchObject({ extraAprobadaMin: 60, extraPendienteMin: 30, extraRechazadaMin: 0 });
    expect(r.penalidadTardanza).toEqual({ total: 20, detalle: [{ fecha: '2026-11-01', minutos: 60, monto: 20 }] });
    expect(r.adelantos).toEqual([{ id: 31, fecha: '2026-11-05', monto: 50, motivo: 'Adelanto' }]);
    expect(r.descuentos.map((x: any) => x.etiqueta).sort()).toEqual(['CONSUMO', 'CONSUMO', 'NETFLIX', 'PRESTAMO']);
    expect(r.descuentos.find((x: any) => x.etiqueta === 'NETFLIX').monto).toBe(6.56); // 1,64 × 4 en mensual
    expect(r.prestamos).toEqual([{ id: 91, capital: 100, interesPctMensual: 10, interes: 20, cuota: 60, saldo: 120, cuotasPagadas: 0, cuotasTotales: 2, estado: 'ACTIVO' }]);
    expect(r.serviciosExtra).toEqual([{ nombre: 'Netflix', monto: 1.64, periodicidad: 'SEMANAL', activo: true }]);
    expect(r.estadoPago).toBe('PENDIENTE');
    expect(r.pagadoEn).toBeNull();
    // nada ajeno ni interno
    const txt = JSON.stringify(r);
    expect(txt).not.toContain('nota interna');
    expect(txt).not.toContain('Pérez');
    expect(r).not.toHaveProperty('pago');
    expect(r).not.toHaveProperty('filas');
  });
  it('consulta SIEMPRE la cuenta del token: el controlador ignora cualquier partyId enviado', async () => {
    const mia = jest.fn(async () => ({ conSueldo: false }));
    const ctrl = new MiPlanillaController({ miPlanilla: mia } as any);
    await ctrl.mia({ usuario: { partyId: 7n } }, { periodo: '2026-10-15', partyId: 99 } as any);
    expect(mia).toHaveBeenCalledWith(7n, '2026-10-15');
  });
  it('período anterior pagado: cifras congeladas, estado PAGADO y fecha de pago', async () => {
    const m = montar();
    const sinConsumos = ['1', '2'];
    await m.svc.pagar(7, '2026-11-15', sinConsumos, ADMIN, undefined, AHORA);
    const r: any = await m.svc.miPlanilla(LUIS, '2026-11-02', AHORA);
    expect(r.estadoPago).toBe('PAGADO');
    expect(r.pagadoEn).toBe(AHORA.toISOString());
    expect(r.neto).toBe(600);
    expect((await m.svc.miPlanilla(LUIS, '2099-01-01', AHORA) as any).periodo.desde).toBe('2026-12-01'); // futuro = actual
  });
  it('indica si el período es el en curso y trae reglas, consumos y días; sin vínculo responde estado útil', async () => {
    const m = montar();
    const pasado: any = await m.svc.miPlanilla(LUIS, '2026-11-15', AHORA);
    expect(pasado).toMatchObject({ hoy: '2026-12-05', enCurso: false, conSueldo: true });
    expect(pasado.reglas).toMatchObject({ penalidadTardanzaPct: 100, toleranciaMin: 5 });
    expect(Array.isArray(pasado.consumos)).toBe(true);
    expect(Array.isArray(pasado.dias)).toBe(true);
    const enCurso: any = await m.svc.miPlanilla(LUIS, undefined, AHORA);
    expect(enCurso.enCurso).toBe(true);
    expect(await m.svc.miPlanilla(null, undefined, AHORA)).toMatchObject({ conSueldo: false, sinVinculo: true });
  });
});

describe('planilla por semana y por mes (lista con modo)', () => {
  const pagarSemana = (m: ReturnType<typeof montar>, fecha: string) => m.svc.pagar(7, fecha, [], ADMIN, undefined, AHORA);

  it('sin modo: el período de cada persona según su modalidad (compatibilidad)', async () => {
    const { svc } = montar();
    const r = await svc.listar('2026-11-15', AHORA);
    expect(r.modo).toBeNull();
    expect(r.filas[0].periodo).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
  });

  it('MES con persona MENSUAL: su mes, entra en los totales', async () => {
    const { svc } = montar();
    const r = await svc.listar('2026-11-15', AHORA, 'MES');
    expect(r.vista).toEqual({ desde: '2026-11-01', hasta: '2026-11-30' });
    expect(r.filas[0].fueraDeModalidad).toBeUndefined();
    expect(r.totales).toMatchObject({ personas: 1, aPagar: 534.5, pagado: 0, pendiente: 534.5 });
  });

  it('SEMANA con persona MENSUAL: se muestra su mes con aviso y NO suma en los totales', async () => {
    const { svc } = montar();
    const r = await svc.listar('2026-11-11', AHORA, 'SEMANA');
    expect(r.vista).toEqual({ desde: '2026-11-09', hasta: '2026-11-15' });
    expect(r.filas[0]).toMatchObject({ fueraDeModalidad: true, periodo: { desde: '2026-11-01', hasta: '2026-11-30' } });
    expect(r.filas[0].aviso).toMatch(/por mes/);
    expect(r.totales).toMatchObject({ personas: 0, aPagar: 0, pagado: 0, pendiente: 0 });
  });

  it('SEMANA con persona SEMANAL: su semana lunes a domingo', async () => {
    const { svc } = montar({ sueldo: { modalidad: 'SEMANAL' } });
    const r = await svc.listar('2026-11-11', AHORA, 'SEMANA');
    expect(r.filas[0].periodo).toEqual({ desde: '2026-11-09', hasta: '2026-11-15' });
    expect(r.filas[0].semanas).toBeUndefined();
    expect(r.totales.personas).toBe(1);
  });

  it('MES con persona SEMANAL: suma las semanas cuyo domingo cae en el mes (5 en noviembre 2026), cada una con su estado', async () => {
    const m = montar({ sueldo: { modalidad: 'SEMANAL' } });
    const antes = await m.svc.listar('2026-11-15', AHORA, 'MES');
    const f = antes.filas[0];
    expect(f.semanas.map((x: any) => x.desde)).toEqual(['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23']);
    expect(f.aviso).toMatch(/por semana/);
    expect(f.neto).toBeCloseTo(f.semanas.reduce((a: number, x: any) => a + x.neto, 0), 2);
    expect(f.estado).toBe('ABIERTO');
    expect(f.abrirFecha).toBe('2026-10-26');

    // una semana pagada queda congelada: el total del mes no cambia y se refleja en «pagado»
    await pagarSemana(m, '2026-11-09');
    const despues = await m.svc.listar('2026-11-15', AHORA, 'MES');
    const g = despues.filas[0];
    expect(g.semanas.filter((x: any) => x.estado === 'PAGADO')).toHaveLength(1);
    expect(g.estado).toBe('ABIERTO');
    expect(g.netoPagado).toBeGreaterThan(0);
    expect(despues.totales.pagado).toBe(g.netoPagado);
    expect(despues.totales.pendiente).toBeCloseTo(despues.totales.aPagar - despues.totales.pagado, 2);
  });
});

describe('consumos del personal en la planilla (misma fuente que Admin › Créditos)', () => {
  const oct = { id: 3n, party_id: LUIS, fecha: d('2026-10-20'), pedido_id: 99n, monto: 12, pagado_en: null, pedido: { codigo: 'P-99' } };

  it('lista productos y separa los de períodos anteriores: sin cobrar por defecto, con total aparte', async () => {
    const { svc, consumos } = montar({ consumosExtra: [oct] });
    consumos[0].pedido = { codigo: 'P-100', lineas: [{ cantidad: 2, nombre: 'Café', tamano: 'Grande', linea_combo_id: null }, { cantidad: 1, nombre: 'Parte combo', linea_combo_id: 5n }] };
    const r = await svc.detalle(7, '2026-11-15', [], AHORA);
    const por = Object.fromEntries(r.consumos.map((c: any) => [c.id, c]));
    expect(por['1']).toMatchObject({ anterior: false, cobrar: true, productos: ['2 × Café (Grande)'] });
    expect(por['3']).toMatchObject({ anterior: true, cobrar: false });
    expect(r.consumosAnterioresPendiente).toBe(12);
    expect(r.resultado.consumosCobrados).toBe(65.5);
    // marcarlo lo cobra en este pago
    const inc = await svc.detalle(7, '2026-11-15', [], AHORA, { incluirAnteriores: ['3'] });
    expect(inc.resultado.consumosCobrados).toBe(77.5);
    expect(inc.consumosAnterioresPendiente).toBe(0);
  });

  it('pagar deja COBRADOS (fecha, planilla y período) solo los marcados; el resto sigue pendiente', async () => {
    const { svc, consumos } = montar({ consumosExtra: [oct] });
    const pago = await svc.pagar(7, '2026-11-15', ['2'], ADMIN, undefined, AHORA, {}, { sinDescontarAnteriores: true });
    expect(pago.neto).toBe(560);
    expect(consumos[0]).toMatchObject({ pago_modo: 'PLANILLA', planilla_periodo_id: BigInt(pago.periodoId) });
    expect(consumos[0].pagado_en).toBeInstanceOf(Date);
    expect(consumos[1].pagado_en).toBeNull(); // excluido: pasa al siguiente
    expect(consumos[2].pagado_en).toBeNull(); // anterior sin marcar
    expect(consumos[1].planilla_periodo_id).toBeUndefined();
  });

  it('sin doble cobro: un consumo ya cobrado no se cobra en otra planilla', async () => {
    const { svc, consumos } = montar();
    consumos[0].pagado_en = AHORA; // lo cobró alguien antes (p. ej. a mano en Créditos)
    const r = await svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.consumos.map((c: any) => c.id)).toEqual(['2']);
    expect(r.resultado.consumosCobrados).toBe(25.5);
  });

  it('reabrir devuelve a pendiente y limpia el enlace con la planilla', async () => {
    const { svc, consumos } = montar();
    const { periodoId } = await svc.pagar(7, '2026-11-15', [], ADMIN, undefined, AHORA);
    expect(consumos.every((c) => c.planilla_periodo_id === BigInt(periodoId))).toBe(true);
    await svc.reabrir(periodoId, 'Faltaba un descuento por producto roto', ADMIN);
    expect(consumos.every((c) => c.pagado_en === null && c.planilla_periodo_id === null)).toBe(true);
    const otra = await svc.pagar(7, '2026-11-15', [], ADMIN, undefined, AHORA);
    expect(otra.periodoId).not.toBe(periodoId);
    expect(consumos.every((c) => c.planilla_periodo_id === BigInt(otra.periodoId))).toBe(true);
  });
});

describe('neto con todos los descuentos, sin doble descuento', () => {
  it('neto = ganado + bonos − consumos − descuentos − penalidad − cuotas − servicios − adelantos', async () => {
    const m = montar({ recurrentes: [{ id: 5n, tipo: 'NETFLIX', nombre: 'Netflix', monto: 1.64 }] });
    m.dias[0] = { ...m.dias[0], estado: 'TARDANZA', marcas: [{ tipo: 'ENTRADA', minutos: 840, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1080, estado: 'VALIDA' }] } as any; // 60 min tarde
    m.poner({ id: 90n, party_id: LUIS, monto: 300, num_cuotas: 3, periodicidad: 'MENSUAL', fecha_inicio: d('2026-11-01'), estado: 'ACTIVO', motivo: null }, [100, 100, 100]);
    await m.svc.crearAjuste('ADELANTO', { partyId: 7, fecha: '2026-11-12', monto: 50, motivo: 'Adelanto' }, ADMIN);
    await m.svc.crearAjuste('DESCUENTO', { partyId: 7, fecha: '2026-11-13', monto: 10, motivo: 'Vaso roto', categoria: 'DANO' }, ADMIN);
    await m.svc.crearAjuste('BONO', { partyId: 7, fecha: '2026-11-14', monto: 20, motivo: 'Premio' }, ADMIN);
    const r = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    const x = r.resultado;
    // 30 h × 20 = 600; la hora tarde no se paga (−20) y se penaliza 20
    expect(x.ganado).toBe(580);
    expect(x.penalidadTardanza).toBe(20);
    expect(x.consumosCobrados).toBe(65.5);
    expect(x.descuentosPorCategoria).toMatchObject({ DANO: 10, PRESTAMO: 100, NETFLIX: 6.56 });
    expect(x.descuentos).toBe(116.56); // sin el consumo ni la penalidad: no se cuentan dos veces
    expect(x.netoAPagar).toBe(580 + 20 - 65.5 - 116.56 - 20); // 397.94
    expect(x.neto).toBe(347.94); // − 50 de adelanto
    expect(r.excel.diferencia).toBe(347.94);
    // la fila de la lista trae exactamente lo mismo
    const fila = (await m.svc.listar('2026-11-15', AHORA, 'MES')).filas[0];
    expect(fila.neto).toBe(347.94);
  });

  it('sueldo con vigencia: cada día se paga con el valor hora vigente ese día', async () => {
    const fila = (desde: string, tarifa: number) => ({ party_id: LUIS, vigente_desde: d(desde), modalidad: 'MENSUAL', monto_semanal: 0, monto_mensual: 0, metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: tarifa });
    const m = montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 20 }, vigencias: [fila('1900-01-01', 10), fila('2026-11-04', 20)] });
    const r = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    // días 1-3 (5 h c/u) a S/ 10 + días 4-6 a S/ 20
    expect(r.resultado.pagoTrabajado).toBe(450);
  });

  it('cambiar el sueldo crea una fila con fecha y conserva el historial (lo anterior queda «desde siempre»)', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS' } });
    const upsert = jest.fn(async () => ({}));
    (m.svc as any).prisma.sueldoPersonal.upsert = upsert;
    await m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1500, vigenteDesde: '2026-11-10' }, ADMIN, undefined, AHORA);
    expect(m.vigencias.map((v) => [v.vigente_desde.toISOString().slice(0, 10), Number(v.monto_mensual)])).toEqual([['1900-01-01', 1000], ['2026-11-10', 1500]]);
    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({ update: expect.objectContaining({ monto_mensual: 1500 }) }));
    const h = (await m.svc.obtenerSueldo(7)).historial;
    expect(h.map((x: any) => x.vigenteDesde)).toEqual(['2026-11-10', null]);
  });

  it('un sueldo no puede regir desde el futuro ni desde un período ya pagado', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS' } });
    await expect(m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1500, vigenteDesde: '2999-01-01' }, ADMIN, undefined, AHORA)).rejects.toMatchObject({ response: { codigo: 'FECHA_FUTURA' } });
    m.periodos.push({ id: 99n, party_id: LUIS, estado: 'PAGADO', desde: d('2026-11-01'), hasta: d('2026-11-30') });
    await expect(m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1500, vigenteDesde: '2026-11-20' }, ADMIN, undefined, AHORA)).rejects.toMatchObject({ response: { codigo: 'PERIODO_PAGADO' } });
  });

  it('sin fecha, el sueldo nuevo rige desde el inicio del período abierto (no desde hoy) y nunca antes de lo pagado', async () => {
    // AHORA = sábado 05/12: la semana va del lunes 30/11 al domingo 06/12
    const m = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS' } });
    await m.svc.guardarSueldo(7, { modalidad: 'SEMANAL', monto: 400, soloDesdeHoy: true }, ADMIN, undefined, AHORA);
    expect(m.vigencias.map((v) => v.vigente_desde.toISOString().slice(0, 10))).toEqual(['1900-01-01', '2026-11-30']);
    const m2 = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS' } });
    m2.periodos.push({ id: 98n, party_id: LUIS, estado: 'PAGADO', desde: d('2026-11-25'), hasta: d('2026-12-01') });
    await m2.svc.guardarSueldo(7, { modalidad: 'SEMANAL', monto: 400 }, ADMIN, undefined, AHORA);
    expect(m2.vigencias.map((v) => v.vigente_desde.toISOString().slice(0, 10))).toEqual(['1900-01-01', '2026-12-02']);
  });

  it('sin fecha, si el período anterior sigue sin pagar avisa (PERIODO_ANTERIOR_ABIERTO) y no guarda nada; con la fecha de ese período o soloDesdeHoy sí guarda', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS' } });
    await expect(m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1500 }, ADMIN, undefined, AHORA))
      .rejects.toMatchObject({ response: { codigo: 'PERIODO_ANTERIOR_ABIERTO', desde: '2026-12-01', anteriorDesde: '2026-11-01', anteriorHasta: '2026-11-30' } });
    expect(m.vigencias).toHaveLength(0);
    await m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1500, vigenteDesde: '2026-11-01' }, ADMIN, undefined, AHORA);
    expect(m.vigencias.map((v) => v.vigente_desde.toISOString().slice(0, 10))).toEqual(['1900-01-01', '2026-11-01']);
    const q = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS' } });
    await q.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1500, soloDesdeHoy: true }, ADMIN, undefined, AHORA);
    expect(q.vigencias.map((v) => v.vigente_desde.toISOString().slice(0, 10))).toEqual(['1900-01-01', '2026-12-01']);
    // período anterior ya pagado: no hay nada que preguntar
    const p = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS' } });
    p.periodos.push({ id: 97n, party_id: LUIS, estado: 'PAGADO', desde: d('2026-11-01'), hasta: d('2026-11-30') });
    await p.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1500 }, ADMIN, undefined, AHORA);
    expect(p.vigencias.map((v) => v.vigente_desde.toISOString().slice(0, 10))).toEqual(['1900-01-01', '2026-12-01']);
  });

  it('horas extra desde X (modo planilla): el exceso sobre el umbral lleva el recargo y el resultado lo expone; sin umbral queda igual', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 20, horas_extra_desde: 20 } });
    const r = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    // 30 h trabajadas, umbral 20 h → exceso 10 h × 20 × 0.25 = 50
    expect([r.resultado.umbralExtraHoras, r.resultado.horasPeriodoMin, r.resultado.extraSobreUmbralMin, r.resultado.recargoExtra]).toEqual([20, 1800, 600, 50]);
    expect(r.resultado.ganado).toBe(650);
    const sin = await montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 20 } }).svc.detalle(7, '2026-11-15', [], AHORA);
    expect([sin.resultado.umbralExtraHoras, sin.resultado.recargoExtra, sin.resultado.ganado]).toEqual([null, 0, 600]);
  });

  it('horas extra desde X: se guarda con vigencia, se lee en el historial y null lo borra; el umbral sale del sueldo vigente del período', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS' } });
    await m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1000, horasExtraDesde: 240, vigenteDesde: '2026-11-10' }, ADMIN, undefined, AHORA);
    expect(m.vigencias.map((v) => [v.vigente_desde.toISOString().slice(0, 10), v.horas_extra_desde ?? null])).toEqual([['1900-01-01', null], ['2026-11-10', 240]]);
    expect((await m.svc.obtenerSueldo(7)).historial.map((x: any) => x.horasExtraDesde)).toEqual([240, null]);
    // el umbral del período lo da la fila vigente al final del período (mes de noviembre → 240)
    expect((await m.svc.detalle(7, '2026-11-15', [], AHORA)).resultado.umbralExtraHoras).toBe(240);
    // quitar el umbral (la persona ya lo tenía): fila nueva con null, el historial conserva el 240 anterior
    const q = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS', horas_extra_desde: 240 } });
    await q.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1000, horasExtraDesde: null, vigenteDesde: '2026-11-20' }, ADMIN, undefined, AHORA);
    expect((await q.svc.obtenerSueldo(7)).historial.map((x: any) => x.horasExtraDesde)).toEqual([null, 240]);
  });

  it('descansos pagados: el detalle los suma (sueldo vigente) y expone los campos; sin ellos todo queda igual', async () => {
    // 1 nov (domingo, trabajó) y 8 nov con turno de 5 h; 15, 22 y 29 sin turno → promedio 5 h. 5 × 5 h × 20 = 500
    const m = montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 20, horas_extra_desde: 20, descansos_pagados: [0] } });
    const r = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.resultado.descansosPagadosDias).toEqual(['2026-11-01', '2026-11-08', '2026-11-15', '2026-11-22', '2026-11-29']);
    expect([r.resultado.descansosPagadosMin, r.resultado.pagoDescansos, r.resultado.ganado]).toEqual([1500, 500, 1150]);
    expect(r.descansosPagados).toEqual([0]);
    expect(r.movimientos.filter((x: any) => x.concepto.startsWith('Descanso pagado'))).toHaveLength(5);
    const sinUmbral = await montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 20, descansos_pagados: [0] } }).svc.detalle(7, '2026-11-15', [], AHORA);
    expect([sinUmbral.resultado.descansosPagadosDias, sinUmbral.resultado.pagoDescansos, sinUmbral.resultado.ganado]).toEqual([[], 0, 600]);
    const vacio = await montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 20, horas_extra_desde: 20 } }).svc.detalle(7, '2026-11-15', [], AHORA);
    expect([vacio.resultado.pagoDescansos, vacio.resultado.ganado]).toEqual([0, 650]);
  });

  it('descanso fijo (como el Excel): N días × H horas por período a valor hora, reemplaza a los días de la semana, exige umbral y suma al neto', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 20, horas_extra_desde: 20, descansos_pagados: [0], descanso_fijo_dias: 4, descanso_fijo_horas: 8 } });
    const r = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    // 4 × 8 h × 20 = 640 (no los 5 domingos): ganado = 600 + recargo 50 + 640
    expect(r.resultado.descansosFijos).toEqual({ dias: 4, horas: 8 });
    expect([r.resultado.descansosPagadosDias, r.resultado.descansosPagadosMin, r.resultado.pagoDescansos, r.resultado.ganado]).toEqual([[], 1920, 640, 1290]);
    expect(r.movimientos.filter((x: any) => x.concepto.startsWith('Descanso pagado'))).toEqual([expect.objectContaining({ monto: 640, fecha: null })]);
    const sinUmbral = await montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 20, descanso_fijo_dias: 4, descanso_fijo_horas: 8 } }).svc.detalle(7, '2026-11-15', [], AHORA);
    expect([sinUmbral.resultado.descansosFijos, sinUmbral.resultado.pagoDescansos]).toEqual([null, 0]);
  });

  it('descanso fijo: se guarda con vigencia, se lee, y días sin horas (o al revés) se rechaza', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS', horas_extra_desde: 240 } });
    await expect(m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1000, descansoFijoDias: 4, vigenteDesde: '2026-11-10' }, ADMIN, undefined, AHORA)).rejects.toMatchObject({ response: { codigo: 'DESCANSO_FIJO_INCOMPLETO' } });
    await m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1000, descansoFijoDias: 4, descansoFijoHoras: 8, vigenteDesde: '2026-11-10' }, ADMIN, undefined, AHORA);
    expect(m.vigencias.map((v) => [v.descanso_fijo_dias ?? null, v.descanso_fijo_horas === undefined || v.descanso_fijo_horas === null ? null : Number(v.descanso_fijo_horas)])).toEqual([[null, null], [4, 8]]);
    const q = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS', horas_extra_desde: 240, descanso_fijo_dias: 4, descanso_fijo_horas: 8 } });
    await q.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1000, descansoFijoDias: null, descansoFijoHoras: null, vigenteDesde: '2026-11-20' }, ADMIN, undefined, AHORA);
    expect(q.vigencias.map((v) => v.descanso_fijo_dias ?? null)).toEqual([4, null]);
  });

  it('descansos pagados: se guarda con vigencia (cuenta como cambio de cifras), se lee y [] los borra; Mis pagos los expone', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS', horas_extra_desde: 240 } });
    await m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1000, descansosPagados: [6, 0], vigenteDesde: '2026-11-10' }, ADMIN, undefined, AHORA);
    expect(m.vigencias.map((v) => [v.vigente_desde.toISOString().slice(0, 10), v.descansos_pagados])).toEqual([['1900-01-01', []], ['2026-11-10', [0, 6]]]);
    expect((await m.svc.obtenerSueldo(7)).historial.map((x: any) => x.descansosPagados)).toEqual([[0, 6], []]);
    expect((await m.svc.detalle(7, '2026-11-15', [], AHORA)).descansosPagados).toEqual([0, 6]);
    const q = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS', horas_extra_desde: 240, descansos_pagados: [0] } });
    await q.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1000, descansosPagados: [], vigenteDesde: '2026-11-20' }, ADMIN, undefined, AHORA);
    expect((await q.svc.obtenerSueldo(7)).historial.map((x: any) => x.descansosPagados)).toEqual([[], [0]]);
    // sin tocar el campo, no cambia ni crea fila nueva
    const n = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS', descansos_pagados: [0] } });
    await n.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1000 }, ADMIN, undefined, AHORA);
    expect(n.vigencias).toHaveLength(0);
  });

  it('guardar solo el celular de pago no crea una fila nueva de sueldo', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'DIAS_HORAS' } });
    await m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 1000, pagoMedio: 'YAPE' }, ADMIN);
    expect(m.vigencias).toHaveLength(0);
  });

  it('«Pagar igual»: solo ADMIN, con motivo de 10+ caracteres, y queda auditado y congelado', async () => {
    const m = montar({ estadoDia: 'INCOMPLETO' });
    const MARIA: UsuarioAutenticado = { partyId: 3n, rol: 'CAJERO', debeCambiar: false, roles: ['CAJERO'] };
    await expect(m.svc.pagar(7, '2026-11-15', ['1', '2'], MARIA, undefined, AHORA, {}, { pagarIgualMotivo: 'Se le pagó en efectivo' })).rejects.toMatchObject({ response: { codigo: 'SOLO_ADMIN_PAGA_IGUAL' } });
    await expect(m.svc.pagar(7, '2026-11-15', ['1', '2'], ADMIN, undefined, AHORA, {}, { pagarIgualMotivo: 'corto' })).rejects.toMatchObject({ response: { codigo: 'MOTIVO_REQUERIDO' } });
    await expect(m.svc.pagar(7, '2026-11-15', ['1', '2'], ADMIN, undefined, AHORA, {}, {})).rejects.toMatchObject({ response: { codigo: 'JORNADAS_PENDIENTES' } });
    const r = await m.svc.pagar(7, '2026-11-15', ['1', '2'], ADMIN, undefined, AHORA, {}, { pagarIgualMotivo: 'Se le pagó en efectivo' });
    expect(r.ok).toBe(true);
    expect(m.periodos[0].detalle.pagarIgual).toMatchObject({ motivo: 'Se le pagó en efectivo', jornadas: ['2026-11-07'] });
    const aud = m.auditoria.registrar.mock.calls.map((c: any[]) => c[0]).find((x: any) => x.accion === 'PAGAR_PLANILLA');
    expect(aud.motivo).toBe('Se le pagó en efectivo');
    expect(aud.despues.pagarIgual.jornadasPendientes).toEqual(['2026-11-07']);
  });

  it('pagar sin descontar créditos anteriores deja la confirmación en el pago y en la auditoría', async () => {
    const m = montar({ consumosExtra: [{ id: 3n, party_id: LUIS, fecha: d('2026-10-20'), pedido_id: 99n, monto: 12, pagado_en: null, pedido: { codigo: 'P-99' } }] });
    await m.svc.pagar(7, '2026-11-15', ['1', '2'], ADMIN, undefined, AHORA, {}, { sinDescontarAnteriores: true });
    expect(m.periodos[0].detalle.sinDescontarAnteriores).toEqual({ monto: 12 });
    const aud = m.auditoria.registrar.mock.calls.map((c: any[]) => c[0]).find((x: any) => x.accion === 'PAGAR_PLANILLA');
    expect(aud.despues.sinDescontarAnteriores).toBe(12);
  });

  it('descanso trabajado: se ve como tal, sus horas van como extra, bloquea el pago hasta que el admin lo aprueba y entonces se paga', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 10 }, vigencias: [] });
    m.dias[10] = { jornada: '2026-11-11', estado: 'A_REVISAR', turno: null, marcas: [{ tipo: 'ENTRADA', minutos: 780, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1080, estado: 'VALIDA' }] } as any;
    const antes = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    const dia = antes.dias.find((x: any) => x.jornada === '2026-11-11');
    expect(dia).toMatchObject({ descansoTrabajado: true, extraMin: 300, extraPendiente: true });
    expect(antes.pendientes).toBe(1);
    await m.svc.aprobarExtra(7, '2026-11-11', true, ADMIN);
    const despues = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    expect(despues.pendientes).toBe(0);
    expect(despues.resultado.pagoExtra).toBe(5 * 10); // descanso trabajado: valor hora normal, sin el 1,25 de la extra
  });
});

describe('selecciones del pago guardadas por persona y período', () => {
  it('unirSelecciones: une la query con lo guardado sin duplicar y cada tipo cae en su lista', () => {
    const r = unirSelecciones(['1'], { cuotas: ['c1'] }, [
      { tipo: 'CONSUMO_EXCLUIDO', ref_id: '1' },
      { tipo: 'CONSUMO_EXCLUIDO', ref_id: '2' },
      { tipo: 'CUOTA_OMITIDA', ref_id: 'c2' },
      { tipo: 'RECURRENTE_OMITIDO', ref_id: '5' },
      { tipo: 'CONSUMO_ANTERIOR_INCLUIDO', ref_id: '9' },
    ]);
    expect(r.excluir).toEqual(['1', '2']);
    expect(r.omitir.cuotas).toEqual(['c1', 'c2']);
    expect(r.omitir.recurrentes).toEqual(['5']);
    expect(r.omitir.incluirAnteriores).toEqual(['9']);
  });

  it('marcar un consumo lo deja fuera del cobro y quitarlo lo vuelve a cobrar; queda en auditoría', async () => {
    const m = montar();
    await m.svc.seleccionar(7, '2026-11-15', 'CONSUMO_EXCLUIDO', '1', true, ADMIN);
    expect(m.selecciones).toHaveLength(1);
    const marcado = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    expect(marcado.consumos.find((c: any) => c.id === '1').cobrar).toBe(false);
    expect(m.auditoria.registrar).toHaveBeenCalled();
    await m.svc.seleccionar(7, '2026-11-15', 'CONSUMO_EXCLUIDO', '1', false, ADMIN);
    expect(m.selecciones).toHaveLength(0);
    const quitado = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    expect(quitado.consumos.find((c: any) => c.id === '1').cobrar).toBe(true);
  });

  it('el pago usa las selecciones guardadas sin que lleguen por query', async () => {
    const m = montar();
    await m.svc.seleccionar(7, '2026-11-15', 'CONSUMO_EXCLUIDO', '1', true, ADMIN);
    const { periodoId } = await m.svc.pagar(7, '2026-11-15', [], ADMIN, undefined, AHORA);
    expect(m.consumos.find((c) => c.id === 1n)!.pagado_en).toBeNull();
    expect(m.consumos.find((c) => c.id === 2n)!.planilla_periodo_id).toBe(BigInt(periodoId));
  });

  it('un período pagado no admite cambios de selección', async () => {
    const m = montar();
    m.periodos.push({ id: 50n, party_id: LUIS, estado: 'PAGADO', desde: d('2026-11-01'), hasta: d('2026-11-30') });
    await expect(m.svc.seleccionar(7, '2026-11-15', 'CONSUMO_EXCLUIDO', '1', true, ADMIN)).rejects.toThrow();
    expect(m.selecciones).toHaveLength(0);
  });

  it('un descuento personalizado que empieza después: no entra y se explica con el próximo período', async () => {
    const m = montar({ sueldo: { modalidad: 'SEMANAL' }, recurrentes: [{ id: 5n, party_id: LUIS, tipo: 'NETFLIX', nombre: 'Netflix', monto: 1.64, periodicidad: 'SEMANAL', signo: 'DESCUENTO', valor_tipo: 'MONTO', desde: d('2026-11-16'), hasta: null }] });
    const r = await m.svc.detalle(7, '2026-11-09', [], AHORA);
    expect(r.recurrentes).toEqual([]);
    expect(r.recurrentesFueraDePeriodo).toEqual([expect.objectContaining({ nombre: 'Netflix', estado: 'EMPIEZA', desde: '2026-11-16', proximoPeriodo: { desde: '2026-11-16', hasta: '2026-11-22' } })]);
    expect(r.desglose.find((x: any) => x.concepto === 'Netflix')).toBeUndefined();
  });

  it('el desglose suma lo que resta el neto (tardanza, consumos, descuentos y recurrentes)', async () => {
    const m = montar({ sueldo: { modalidad: 'SEMANAL' }, recurrentes: [{ id: 5n, party_id: LUIS, tipo: 'NETFLIX', nombre: 'Netflix', monto: 1.64, periodicidad: 'SEMANAL', signo: 'DESCUENTO', valor_tipo: 'MONTO', desde: d('2026-11-16'), hasta: null }] });
    await m.svc.crearAjuste('DESCUENTO', { partyId: 7, fecha: '2026-11-17', monto: 10, motivo: 'Vaso roto', categoria: 'DANO' }, ADMIN);
    const r = await m.svc.detalle(7, '2026-11-16', [], AHORA);
    expect(r.desglose.find((x: any) => x.concepto === 'Netflix')).toEqual(expect.objectContaining({ grupo: 'RECURRENTE', monto: 1.64 }));
    expect(r.desglose.find((x: any) => x.concepto === 'Daño')).toEqual(expect.objectContaining({ grupo: 'DESCUENTO', monto: 10, detalle: 'Vaso roto' }));
    const restas = r.desglose.filter((x: any) => ['TARDANZA', 'CONSUMO', 'DESCUENTO', 'PRESTAMO', 'RECURRENTE'].includes(x.grupo)).reduce((a: number, x: any) => a + x.monto, 0);
    expect(Math.round(restas * 100) / 100).toBe(Math.round((r.resultado.descuentos + r.resultado.consumosCobrados + r.resultado.penalidadTardanza) * 100) / 100);
  });
});

describe('PlanillaService.listarRango', () => {
  it('suma las horas y el ganado de TODO el rango libre (no del período) y no cuenta descuentos automáticos', async () => {
    const m = montar({ recurrentes: [{ id: 5n, tipo: 'NETFLIX', nombre: 'Netflix', monto: 1.64 }] });
    // jornadas 1 a 6 de noviembre: 6 días × 5 h = 30 h; sueldo mensual 1000, 50 h programadas en el mes
    const r = await m.svc.listar(undefined, AHORA, 'RANGO', { desde: '2026-11-01', hasta: '2026-11-06' });
    expect(r.modo).toBe('RANGO');
    expect(r.vista).toEqual({ desde: '2026-11-01', hasta: '2026-11-06' });
    const f = r.filas[0];
    expect(f.estimado).toBe(true);
    expect(f.trabajadasH).toBe(30);
    expect(f.excel.descuentosPorCategoria.NETFLIX).toBeUndefined();
    expect(r.totales.aPagar).toBe(f.neto);
  });

  it('rechaza rangos invertidos o de más de 93 días', async () => {
    const m = montar();
    await expect(m.svc.listar(undefined, AHORA, 'RANGO', { desde: '2026-11-10', hasta: '2026-11-01' })).rejects.toMatchObject({ response: { codigo: 'RANGO_INVALIDO' } });
    await expect(m.svc.listar(undefined, AHORA, 'RANGO', { desde: '2026-01-01', hasta: '2026-11-01' })).rejects.toMatchObject({ response: { codigo: 'RANGO_LARGO' } });
  });
});

describe('PlanillaService: tarifas especiales por persona (datos ficticios)', () => {
  // Sueldo mensual 1000 con 50 h programadas = valor hora 20. Domingo 01/11 trabajado 13:00-18:00 (5 h).
  const regla = (over: Fila = {}): Fila => ({ id: 1n, party_id: LUIS, dia_semana: 0, desde_minutos: 17 * 60, tarifa_hora: 15, vigente_desde: d('2026-11-01'), vigente_hasta: null, activa: true, nota: null, creado_por: 1n, ...over });

  it('desde las 17:00 del domingo: 4 h a valor hora normal (20) + 1 h a la tarifa especial (15) = 95 y el día lo explica', async () => {
    const { svc } = montar({ tarifas: [regla()] });
    const r = await svc.detalle(7, '2026-11-15', [], AHORA);
    const dom = r.dias.find((x: any) => x.jornada === '2026-11-01');
    expect(dom.ganado).toBe(95);
    expect(dom.tarifaEspecial).toEqual({ desdeHora: '17:00', tarifaHora: 15, horasEspecialesH: 1, ganadoEspecial: 15 });
    expect(r.dias.find((x: any) => x.jornada === '2026-11-02').tarifaEspecial).toBeNull();
  });

  it('una regla que empieza después no cambia el pago del domingo', async () => {
    const { svc } = montar({ tarifas: [regla({ vigente_desde: d('2026-11-08') })] });
    const r = await svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.dias.find((x: any) => x.jornada === '2026-11-01')).toMatchObject({ ganado: 100, tarifaEspecial: null });
  });

  it('crear usa los valores por defecto de la pantalla (vigente desde hoy) y guarda la hora como minutos', async () => {
    const m = montar();
    await m.svc.crearTarifaEspecial({ partyId: 7, diaSemana: 0, desdeHora: '19:00', tarifaHora: 15 }, ADMIN, undefined, NOV);
    expect(m.tarifas[0]).toMatchObject({ party_id: LUIS, dia_semana: 0, desde_minutos: 19 * 60, tarifa_hora: 15, activa: true });
    expect(m.tarifas[0].vigente_desde).toEqual(d('2026-11-15'));
    expect(m.tarifas[0].vigente_hasta).toBeNull();
    expect(m.auditoria.registrar).toHaveBeenCalled();
  });

  it('no admite dos reglas activas del mismo día con vigencias que se cruzan', async () => {
    const m = montar({ tarifas: [regla({ vigente_desde: d('2026-11-15') })] });
    await expect(m.svc.crearTarifaEspecial({ partyId: 7, diaSemana: 0, desdeHora: '19:00', tarifaHora: 15, vigenteDesde: '2026-11-22' }, ADMIN, undefined, NOV))
      .rejects.toMatchObject({ response: { codigo: 'TARIFA_INVALIDA' } });
  });

  it('valida tarifa > 0 y hora HH:MM', async () => {
    const m = montar();
    await expect(m.svc.crearTarifaEspecial({ partyId: 7, diaSemana: 0, desdeHora: '19:00', tarifaHora: 0 }, ADMIN, undefined, NOV)).rejects.toMatchObject({ response: { codigo: 'TARIFA_INVALIDA' } });
    await expect(m.svc.crearTarifaEspecial({ partyId: 7, diaSemana: 0, desdeHora: '25:00', tarifaHora: 15 }, ADMIN, undefined, NOV)).rejects.toMatchObject({ response: { codigo: 'HORA_INVALIDA' } });
  });

  it('desactivar una regla la saca del cálculo sin borrarla', async () => {
    const m = montar({ tarifas: [regla()] });
    await m.svc.editarTarifaEspecial(1, { activa: false }, ADMIN);
    expect(m.tarifas[0].activa).toBe(false);
    const r = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.dias.find((x: any) => x.jornada === '2026-11-01')).toMatchObject({ ganado: 100, tarifaEspecial: null });
  });
});


describe('auditoría de planilla: bloqueos al pagar', () => {
  const OTRA: UsuarioAutenticado = { partyId: 3n, rol: 'CAJERO', debeCambiar: false, roles: ['CAJERO'] };
  const sinConsumos = ['1', '2'];
  const pagar = (m: ReturnType<typeof montar>, extra: any = {}, ahora = AHORA, usuario = ADMIN) => m.svc.pagar(7, '2026-11-15', sinConsumos, usuario, undefined, ahora, {}, extra);

  it('extra sin aprobar: la lista muestra horas marcadas y «extra sin aprobar», cuenta como pendiente y «pagar igual» la deja pasar', async () => {
    const m = montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 10 } });
    // 1/11: sale 2 h después de su turno → extra sin aprobar (el día no es incompleto)
    m.dias[0] = { ...m.dias[0], marcas: [{ tipo: 'ENTRADA', minutos: 780, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1200, estado: 'VALIDA' }] } as any;
    const det = await m.svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(det.extraSinAprobarH).toBe(2);
    expect(det.excel.horasMarcadas).toBe(32);
    expect(det.resultado.pagoExtra).toBe(0);
    expect(det.pendientes).toBeGreaterThanOrEqual(1);
    expect(det.jornadasPorRevisar).toContain('2026-11-01');
    const lista = await m.svc.listar('2026-11-15', AHORA);
    expect(lista.filas[0]).toMatchObject({ extraSinAprobarH: 2, horasMarcadasH: 32 });
    await expect(pagar(m)).rejects.toMatchObject({ response: { codigo: 'JORNADAS_PENDIENTES' } });
    await expect(pagar(m, { pagarIgualMotivo: 'La extra no se aprueba' })).resolves.toMatchObject({ ok: true });
  });

  it('PERIODO_EN_CURSO: no se paga un período que no terminó salvo ADMIN con motivo', async () => {
    const m = montar();
    const hoy = new Date('2026-11-20T15:00:00Z');
    await expect(pagar(m, {}, hoy)).rejects.toMatchObject({ response: { codigo: 'PERIODO_EN_CURSO' } });
    await expect(pagar(m, { periodoEnCursoMotivo: 'Se va de viaje mañana' }, hoy, OTRA)).rejects.toMatchObject({ response: { codigo: 'SOLO_ADMIN_PAGA_EN_CURSO' } });
    await expect(pagar(m, { periodoEnCursoMotivo: 'corto' }, hoy)).rejects.toMatchObject({ response: { codigo: 'MOTIVO_REQUERIDO' } });
    expect(m.periodos).toHaveLength(0);
    await pagar(m, { periodoEnCursoMotivo: 'Se va de viaje mañana' }, hoy);
    expect(m.periodos[0].detalle.pagadoEnCurso).toEqual({ motivo: 'Se va de viaje mañana' });
  });

  it('PERIODO_SOLAPADO: un período pagado con otro rango (cambio de modalidad) bloquea pagar los mismos días', async () => {
    const m = montar();
    m.periodos.push({ id: 90n, party_id: LUIS, estado: 'PAGADO', desde: d('2026-11-09'), hasta: d('2026-11-15'), neto: 100, detalle: {}, pagado_en: AHORA, pagado_por: 1n });
    const det = await m.svc.detalle(7, '2026-11-15', sinConsumos, AHORA);
    expect(det.periodoSolapado).toEqual({ desde: '2026-11-09', hasta: '2026-11-15' });
    await expect(pagar(m)).rejects.toMatchObject({ response: { codigo: 'PERIODO_SOLAPADO' } });
    expect(m.periodos).toHaveLength(1);
  });

  it('NETO_NEGATIVO: un adelanto mayor a lo ganado bloquea el pago y no marca consumos', async () => {
    const m = montar();
    await m.svc.crearAjuste('ADELANTO', { partyId: 7, fecha: '2026-11-12', monto: 900, motivo: 'Adelanto grande' }, ADMIN);
    await expect(m.svc.pagar(7, '2026-11-15', [], ADMIN, undefined, AHORA, {}, { sinDescontarAnteriores: true })).rejects.toMatchObject({ response: { codigo: 'NETO_NEGATIVO' } });
    expect(m.periodos).toHaveLength(0);
    expect(m.consumos.every((c) => !c.pagado_en)).toBe(true);
  });

  it('P2002 al pagar (doble clic) responde 409 PERIODO_YA_PAGADO, no 500', async () => {
    const m = montar();
    (m.svc as any).prisma.$transaction = async () => { throw Object.assign(new Error('unique'), { code: 'P2002' }); };
    await expect(pagar(m)).rejects.toMatchObject({ response: { codigo: 'PERIODO_YA_PAGADO' } });
  });

  it('créditos anteriores sin cobrar: la API exige la confirmación aunque el front no la envíe', async () => {
    const m = montar({ consumosExtra: [{ id: 3n, party_id: LUIS, fecha: d('2026-10-20'), pedido_id: 99n, monto: 12, pagado_en: null, pedido: { codigo: 'P-99' } }] });
    await expect(pagar(m)).rejects.toMatchObject({ response: { codigo: 'CREDITOS_ANTERIORES_PENDIENTES' } });
    await expect(pagar(m, { sinDescontarAnteriores: true })).resolves.toMatchObject({ ok: true });
    expect(m.consumos[2].pagado_en).toBeFalsy(); // el anterior no se cobró: sigue pendiente, sin doble cobro
  });

  it('NO_SOBRE_SI_MISMO: nadie ajusta, aprueba extras, paga ni cambia su propio sueldo', async () => {
    const m = montar();
    const YO: UsuarioAutenticado = { partyId: LUIS, rol: 'CAJERO', debeCambiar: false, roles: ['CAJERO'] };
    const falla = { response: { codigo: 'NO_SOBRE_SI_MISMO' } };
    await expect(m.svc.crearAjuste('BONO', { partyId: 7, fecha: '2026-11-12', monto: 10, motivo: 'Premio' }, YO)).rejects.toMatchObject(falla);
    await expect(m.svc.aprobarExtra(7, '2026-11-11', true, YO)).rejects.toMatchObject(falla);
    await expect(m.svc.guardarSueldo(7, { modalidad: 'MENSUAL', monto: 5000 }, YO)).rejects.toMatchObject(falla);
    await expect(m.svc.pagar(7, '2026-11-15', sinConsumos, YO, undefined, AHORA)).rejects.toMatchObject(falla);
  });

  it('personas sin sueldo salen con la alerta «Sin sueldo configurado»', async () => {
    const m = montar();
    (m.svc as any).prisma.sueldoPersonal.findMany = async () => [];
    const lista = await m.svc.listar('2026-11-15', AHORA);
    expect(lista.filas[0]).toMatchObject({ sueldo: null, sinSueldo: true });
    expect(lista.filas[0].aviso).toMatch(/Sin sueldo configurado/);
  });

  it('descansos pagados: no antes del ingreso ni después del cese del vínculo', async () => {
    const m = montar({
      sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 20, horas_extra_desde: 20, descansos_pagados: [0] },
      vinculo: { tipo: 'PLANILLA', fecha_ingreso: d('2026-11-10'), fecha_fin: d('2026-11-24') },
    });
    const r = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.resultado.descansosPagadosDias).toEqual(['2026-11-15', '2026-11-22']); // sin 1 y 8/11 (antes del ingreso) ni 29/11 (tras el cese)
  });
});

describe('horas extra en modo planilla: quitar y restituir una jornada', () => {
  // Modo planilla: 20 h de umbral, valor hora 20. El 1 de noviembre sale 2 h fuera del turno (120 min extra).
  const conExtra = (sueldo: Fila = {}) => {
    const m = montar({ sueldo: { metodo_valor_hora: 'TARIFA_HORA', tarifa_hora: 20, horas_extra_desde: 20, ...sueldo } });
    m.dias[0] = { jornada: '2026-11-01', estado: 'CUMPLIO', turno: turnoDe(780, 1080), marcas: [{ tipo: 'ENTRADA', minutos: 780, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1200, estado: 'VALIDA' }] } as any;
    return m;
  };

  it('quitar baja el pago y el recargo del umbral; la fila conserva los minutos y queda marcada como quitada; restituir vuelve a las mismas cifras', async () => {
    const m = conExtra();
    const antes = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    const diaAntes = antes.dias.find((x: any) => x.jornada === '2026-11-01');
    expect(diaAntes).toMatchObject({ extraMin: 120, extraAprobada: true, extraQuitada: false });

    await expect(m.svc.aprobarExtra(7, '2026-11-01', false, ADMIN)).resolves.toMatchObject({ ok: true, aprobada: false, modo: 'PLANILLA' });
    expect(m.quitadas).toHaveLength(1);
    expect(m.extrasAprob).toHaveLength(0); // en modo planilla no se toca planilla_extra_aprobada

    const quitado = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    const diaQuitado = quitado.dias.find((x: any) => x.jornada === '2026-11-01');
    expect(diaQuitado).toMatchObject({ extraMin: 120, extraAprobada: false, extraQuitada: true });
    expect(antes.resultado.pagoExtra - quitado.resultado.pagoExtra).toBe(40); // 2 h × 20 que ya no se pagan
    expect(antes.resultado.extraSobreUmbralMin - quitado.resultado.extraSobreUmbralMin).toBe(120);
    expect(antes.resultado.horasPeriodoMin - quitado.resultado.horasPeriodoMin).toBe(120);
    expect(quitado.resultado.ganado).toBeLessThan(antes.resultado.ganado);
    expect(quitado.resultado.extraMin).toBe(0);
    expect(quitado.extraSinAprobarH).toBe(0);
    expect(quitado.pendientes).toBe(antes.pendientes);

    await expect(m.svc.aprobarExtra(7, '2026-11-01', true, ADMIN)).resolves.toMatchObject({ aprobada: true, modo: 'PLANILLA' });
    expect(m.quitadas).toHaveLength(0);
    const restituido = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    expect(restituido.resultado.ganado).toBe(antes.resultado.ganado);
    expect(restituido.resultado.pagoExtra).toBe(antes.resultado.pagoExtra);
    expect(restituido.dias.find((x: any) => x.jornada === '2026-11-01')).toMatchObject({ extraAprobada: true, extraQuitada: false });
  });

  it('la quitada se audita con modo PLANILLA y no cuenta como pendiente ni en la fila resumen', async () => {
    const m = conExtra();
    await m.svc.aprobarExtra(7, '2026-11-01', false, ADMIN);
    const aud = m.auditoria.registrar.mock.calls.map((c: any[]) => c[0]).find((x: any) => x.accion === 'QUITAR_EXTRA');
    expect(aud.despues).toEqual({ jornada: '2026-11-01', modo: 'PLANILLA' });
    const lista = await m.svc.listar('2026-11-15', AHORA, 'MES');
    expect(lista.filas[0]).toMatchObject({ extraSinAprobarH: 0 });
  });

  it('modo normal (sin umbral): aprobarExtra sigue usando planilla_extra_aprobada y no toca las quitadas', async () => {
    const m = montar();
    m.dias[0] = { jornada: '2026-11-01', estado: 'CUMPLIO', turno: turnoDe(780, 1080), marcas: [{ tipo: 'ENTRADA', minutos: 780, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1200, estado: 'VALIDA' }] } as any;
    await expect(m.svc.aprobarExtra(7, '2026-11-01', true, ADMIN)).resolves.toMatchObject({ aprobada: true, modo: 'NORMAL' });
    expect(m.extrasAprob).toHaveLength(1);
    await expect(m.svc.aprobarExtra(7, '2026-11-01', false, ADMIN)).resolves.toMatchObject({ aprobada: false, modo: 'NORMAL' });
    expect(m.quitadas).toHaveLength(0);
    const r = await m.svc.detalle(7, '2026-11-15', [], AHORA);
    expect(r.dias.find((x: any) => x.jornada === '2026-11-01')).toMatchObject({ extraAprobada: false, extraQuitada: false, extraPendiente: true });
  });
});

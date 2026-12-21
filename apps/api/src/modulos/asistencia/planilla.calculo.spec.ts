import { turnoDe } from './asistencia.calculo';
import {
  pagoExtraDia,
  tramoExtraDe,
  calcularDiaPlanilla,
  calcularPlanilla,
  movimientosPlanilla,
  periodoDe,
  sueldoEquivalente,
  DiaPlanilla,
  pagoDia,
  pagoPorDiaPersona,
  PENALIDAD_TARDANZA_PCT_DEFECTO,
  penalidadTardanzaDia,
  valorHoraPersona,
} from './planilla.calculo';

const dia = (over: Partial<DiaPlanilla> = {}): DiaPlanilla => ({
  jornada: '2026-11-02', estado: 'CUMPLIO', programadaMin: 0, trabajadaMin: 0, tardanzaMin: 0, salidaAnticipadaMin: 0, extraMin: 0, ...over,
});
const base = { modalidad: 'MENSUAL' as const, penalidadTardanzaPct: 0, extrasAprobadas: new Set<string>(), consumos: [], descuentos: [], adelantos: [] };

describe('sueldoEquivalente', () => {
  it('mensual a semanal: ×12/52', () => {
    expect(sueldoEquivalente('MENSUAL', 1000)).toEqual({ semanal: 230.77, mensual: 1000 });
  });
  it('semanal a mensual: ×52/12', () => {
    expect(sueldoEquivalente('SEMANAL', 300)).toEqual({ semanal: 300, mensual: 1300 });
  });
});

describe('periodoDe', () => {
  it('semana de lunes a domingo (un domingo pertenece a la semana que termina)', () => {
    expect(periodoDe('SEMANAL', '2026-11-09')).toEqual({ desde: '2026-11-09', hasta: '2026-11-15' });
    expect(periodoDe('SEMANAL', '2026-11-15')).toEqual({ desde: '2026-11-09', hasta: '2026-11-15' });
    expect(periodoDe('SEMANAL', '2026-11-11')).toEqual({ desde: '2026-11-09', hasta: '2026-11-15' });
  });
  it('mes calendario', () => {
    expect(periodoDe('MENSUAL', '2028-02-10')).toEqual({ desde: '2028-02-01', hasta: '2028-02-29' });
  });
});

describe('calcularDiaPlanilla (turno 13:30-22:30 con break 30 min PAGADO, tolerancia 5)', () => {
  const turno = turnoDe(810, 1350, 1050, 1080); // 13:30-22:30, break 17:30-18:00
  const m = (tipo: any, minutos: number) => ({ tipo, minutos, estado: 'VALIDA' as const });
  const completo = (e: number, s: number) => [m('ENTRADA', e), m('SALIDA', s)];

  it('programa 9 h (el break se paga) y paga completo si cumple', () => {
    const r = calcularDiaPlanilla({ jornada: 'x', estado: 'CUMPLIO', turno, marcas: completo(810, 1350) }, 5);
    expect(r).toMatchObject({ programadaMin: 540, trabajadaMin: 540, tardanzaMin: 0, extraMin: 0 });
  });
  it('tardanza dentro de la tolerancia no resta', () => {
    const r = calcularDiaPlanilla({ jornada: 'x', estado: 'CUMPLIO', turno, marcas: completo(814, 1350) }, 5);
    expect(r.trabajadaMin).toBe(540);
    expect(r.tardanzaMin).toBe(0);
  });
  it('tardanza pasada la tolerancia: minutos de tardanza aparte, no se pagan como trabajados', () => {
    const r = calcularDiaPlanilla({ jornada: 'x', estado: 'TARDANZA', turno, marcas: completo(830, 1350) }, 5);
    expect(r.tardanzaMin).toBe(20);
    expect(r.trabajadaMin).toBe(520);
  });
  it('salida anticipada: minutos no trabajados, no se pagan', () => {
    const r = calcularDiaPlanilla({ jornada: 'x', estado: 'SALIO_ANTES', turno, marcas: completo(810, 1290) }, 5);
    expect(r.salidaAnticipadaMin).toBe(60);
    expect(r.trabajadaMin).toBe(480);
  });
  it('el break se paga aunque sea más largo o no se marque', () => {
    const marcas = [m('ENTRADA', 810), m('SALIDA_ALMUERZO', 1050), m('ENTRADA_ALMUERZO', 1110), m('SALIDA', 1350)];
    expect(calcularDiaPlanilla({ jornada: 'x', estado: 'CUMPLIO', turno, marcas, breakMin: 60 }, 5).trabajadaMin).toBe(540);
    expect(calcularDiaPlanilla({ jornada: 'x', estado: 'CUMPLIO', turno, marcas: completo(810, 1350) }, 5).trabajadaMin).toBe(540);
  });
  it('lo trabajado fuera del turno es extra y no entra en el pago base', () => {
    const r = calcularDiaPlanilla({ jornada: 'x', estado: 'SALIO_DESPUES', turno, marcas: completo(810, 1410) }, 5);
    expect(r.extraMin).toBe(60);
    expect(r.trabajadaMin).toBe(540);
  });
  it('entrar y salir ANTES del turno: solo se cuenta lo realmente trabajado como extra (no la distancia hasta el turno)', () => {
    // turno 13:30 (810); entró 09:21 (561) y salió 09:55 (595): 34 min trabajados, no 249 de «llegó antes»
    const r = calcularDiaPlanilla({ jornada: 'x', estado: 'SALIO_ANTES', turno, marcas: completo(561, 595) }, 5);
    expect(r.extraMin).toBe(34);
    expect(r.trabajadaMin).toBe(0);
  });
  it('entrar antes del turno y quedarse todo el turno: el adelanto sí es extra', () => {
    const r = calcularDiaPlanilla({ jornada: 'x', estado: 'CUMPLIO', turno, marcas: completo(750, 1350) }, 5);
    expect(r.extraMin).toBe(60);
    expect(r.trabajadaMin).toBe(540);
  });
  it('entrar y salir DESPUÉS del turno: solo cuenta lo trabajado, no la distancia desde que terminó el turno', () => {
    // turno hasta 22:30 (1350); entró 23:00 (1380) y salió 23:20 (1400): 20 min, no 50
    const r = calcularDiaPlanilla({ jornada: 'x', estado: 'SALIO_DESPUES', turno, marcas: completo(1380, 1400) }, 5);
    expect(r.extraMin).toBe(20);
  });
  it('falta, incompleto o por revisar no pagan', () => {
    for (const estado of ['FALTA', 'INCOMPLETO', 'SIN_SALIDA', 'A_REVISAR', 'SIN_EVALUAR', 'POR_EMPEZAR', 'SIN_MARCAR_ENTRADA'] as const) {
      expect(calcularDiaPlanilla({ jornada: 'x', estado, turno, marcas: completo(810, 1350) }, 5).trabajadaMin).toBe(0);
    }
  });
  it('descanso: sin turno, 0 programado', () => {
    expect(calcularDiaPlanilla({ jornada: 'x', estado: 'DESCANSO', turno: null, marcas: [] }, 5).programadaMin).toBe(0);
  });
});

describe('calcularPlanilla', () => {
  it('ejemplo del dueño: S/1000 mensual, 50 h programadas, 30 h trabajadas = S/600', () => {
    const r = calcularPlanilla({ ...base, sueldoPeriodo: 1000, dias: [dia({ programadaMin: 3000, trabajadaMin: 1800 })] });
    expect(r.valorHora).toBe(20);
    expect(r.ganado).toBe(600);
    expect(r.neto).toBe(600);
  });
  it('la hora extra solo suma si el admin la aprobó', () => {
    const dias = [dia({ jornada: '2026-11-02', programadaMin: 3000, trabajadaMin: 3000, extraMin: 60 })];
    expect(calcularPlanilla({ ...base, sueldoPeriodo: 1000, dias }).ganado).toBe(1000);
    const ap = calcularPlanilla({ ...base, sueldoPeriodo: 1000, dias, extrasAprobadas: new Set(['2026-11-02']) });
    expect(ap.extraMin).toBe(60);
    expect(ap.extraAprobadaMin).toBe(60);
    expect(ap.ganado).toBe(1020);
  });
  it('resta consumos cobrados, descuentos y adelantos; los que pasan al siguiente período no se restan', () => {
    const r = calcularPlanilla({
      ...base,
      sueldoPeriodo: 1000,
      dias: [dia({ programadaMin: 3000, trabajadaMin: 3000 })],
      consumos: [{ id: '1', monto: 40, cobrar: true }, { id: '2', monto: 25.5, cobrar: false }],
      descuentos: [15.25],
      adelantos: [100, 50],
    });
    expect(r.consumosCobrados).toBe(40);
    expect(r.consumosPendientes).toBe(25.5);
    expect(r.neto).toBe(794.75);
  });
  it('el 50 % de tardanza ya no existe: sin factor no hay pago de tardanza ni campo pagoTardanza', () => {
    const r = calcularPlanilla({ ...base, sueldoPeriodo: 1000, dias: [dia({ programadaMin: 3000, trabajadaMin: 1740, tardanzaMin: 60 })] });
    expect(r.pagoTrabajado).toBe(580);
    expect(r.ganado).toBe(580);
    expect(r).not.toHaveProperty('pagoTardanza');
  });
  it('sin horas programadas no hay valor hora ni pago', () => {
    const r = calcularPlanilla({ ...base, sueldoPeriodo: 1000, dias: [] });
    expect(r.ganado).toBe(0);
  });
});

describe('feriados (recargo del valor hora)', () => {
  // 10 días de 8 h = 80 h programadas; sueldo S/1600 → valor hora S/20
  const dias = (rec?: number) => [
    dia({ jornada: '2026-11-01', programadaMin: 480, trabajadaMin: 480, recargo: rec }),
    ...Array.from({ length: 9 }, (_, i) => dia({ jornada: `2026-11-${String(i + 2).padStart(2, '0')}`, programadaMin: 480, trabajadaMin: 480 })),
  ];
  it('8 h en feriado ×2 con valor hora S/20 pagan S/320; el valor hora no cambia', () => {
    const sin = calcularPlanilla({ ...base, sueldoPeriodo: 1600, dias: dias() });
    const con = calcularPlanilla({ ...base, sueldoPeriodo: 1600, dias: dias(2) });
    expect(sin.valorHora).toBe(20);
    expect(con.valorHora).toBe(20);
    expect(con.programadaMin).toBe(sin.programadaMin);
    expect(pagoDia(dias(2)[0], 20, false)).toBe(320);
    expect(con.ganado).toBe(sin.ganado + 160);
  });
  it('sin recargo todo queda igual que antes', () => {
    expect(calcularPlanilla({ ...base, sueldoPeriodo: 1600, dias: dias() }).ganado).toBe(1600);
  });
  it('penalidad en feriado: sobre el valor hora ya recargado', () => {
    const d = dia({ programadaMin: 480, trabajadaMin: 420, tardanzaMin: 60, recargo: 2 });
    expect(pagoDia(d, 20, false)).toBe(7 * 40);
    expect(calcularPlanilla({ ...base, penalidadTardanzaPct: 100, sueldoPeriodo: 160, dias: [d] }).penalidadTardanza).toBe(40);
  });
  it('la hora extra aprobada no lleva recargo', () => {
    expect(pagoDia(dia({ extraMin: 60, recargo: 2 }), 20, true)).toBe(20);
  });
});

describe('valor hora por persona (planilla estilo Excel)', () => {
  const dias = [dia({ programadaMin: 540, trabajadaMin: 625 })]; // 10 h 25 min

  it('DIAS_HORAS: 1500 ÷ 24 ÷ 9 = 6.9444…/h y 10 h 25 min = 72.34', () => {
    const vh = valorHoraPersona({ metodo: 'DIAS_HORAS', sueldoMensual: 1500 })!;
    expect(vh).toBeCloseTo(6.9444, 4);
    const r = calcularPlanilla({ ...base, sueldoPeriodo: 1500, dias, valorHora: vh });
    expect(r.valorHora).toBe(6.94);
    expect(r.ganado).toBe(72.34); // se calcula con el valor hora sin redondear (con 6.94 saldría 72.29)
  });

  it('÷ 8 por persona, defectos 24 y 9, y pago por día', () => {
    expect(valorHoraPersona({ metodo: 'DIAS_HORAS', sueldoMensual: 1200, horasDia: 8 })).toBeCloseTo(6.25, 6);
    expect(valorHoraPersona({ metodo: 'DIAS_HORAS', sueldoMensual: 1080, diasMes: 30, horasDia: 9 })).toBeCloseTo(4, 6);
    expect(pagoPorDiaPersona({ metodo: 'DIAS_HORAS', sueldoMensual: 1500 })).toBe(62.5);
  });

  it('TARIFA_HORA fija por hora (sin sueldo) y PROGRAMADAS depende de las horas del período', () => {
    expect(valorHoraPersona({ metodo: 'TARIFA_HORA', sueldoMensual: 0, tarifaHora: 15 })).toBe(15);
    expect(valorHoraPersona({ metodo: 'PROGRAMADAS', sueldoMensual: 1000 })).toBeNull();
    expect(pagoPorDiaPersona({ metodo: 'TARIFA_HORA', sueldoMensual: 0, tarifaHora: 15 })).toBeNull();
  });

  it('PROGRAMADAS no cambia: sueldo ÷ horas programadas y la extra ×1', () => {
    const d = [dia({ programadaMin: 3000, trabajadaMin: 1800, extraMin: 60 })];
    const r = calcularPlanilla({ ...base, sueldoPeriodo: 1000, dias: d, extrasAprobadas: new Set(['2026-11-02']) });
    expect(r.valorHora).toBe(20);
    expect(r.pagoExtra).toBe(20);
  });

  it('hora extra aprobada ×1.25 y solo si se aprueba', () => {
    const d = [dia({ programadaMin: 540, trabajadaMin: 540, extraMin: 60 })];
    const aprobada = calcularPlanilla({ ...base, sueldoPeriodo: 0, dias: d, valorHora: 8, multiplicadorExtra: 1.25, extrasAprobadas: new Set(['2026-11-02']) });
    expect(aprobada.pagoExtra).toBe(10);
    expect(pagoDia(d[0], 8, true, 1.25)).toBe(82);
    expect(calcularPlanilla({ ...base, sueldoPeriodo: 0, dias: d, valorHora: 8, multiplicadorExtra: 1.25 }).pagoExtra).toBe(0);
  });

  it('neto estilo Excel: total + adicional − descuentos por etiqueta; diferencia = neto − adelantos', () => {
    const d = [dia({ programadaMin: 540, trabajadaMin: 540 })];
    const r = calcularPlanilla({
      ...base,
      sueldoPeriodo: 0,
      dias: d,
      valorHora: 10,
      bonos: [20],
      lineasDescuento: [{ categoria: 'NETFLIX', monto: 1.64 }, { categoria: 'MERMA', monto: 10 }, { categoria: 'MERMA', monto: 5 }],
      consumos: [{ id: '1', monto: 8, cobrar: true }],
      adelantos: [30],
    });
    expect(r.ganado).toBe(90);
    expect(r.descuentosPorCategoria).toEqual({ CONSUMO: 8, NETFLIX: 1.64, MERMA: 15 });
    expect(r.netoAPagar).toBe(85.36); // 90 + 20 − 8 − 16.64
    expect(r.neto).toBe(55.36);
  });
});

describe('penalidad por tardanza (valor del tiempo no pagado × factor)', () => {
  const horaDe = (tardanzaMin: number, vh: number, pct: number, extra: Partial<Parameters<typeof calcularPlanilla>[0]> = {}) =>
    calcularPlanilla({ ...base, penalidadTardanzaPct: pct, sueldoPeriodo: 0, valorHora: vh, dias: [dia({ programadaMin: 540, trabajadaMin: 540 - tardanzaMin, tardanzaMin })], ...extra });

  it('60 min con S/10/h: no se pagan S/10 y se descuentan S/10 (S/20 menos en total)', () => {
    const r = horaDe(60, 10, 100);
    expect(r.pagoTrabajado).toBe(80); // 8 h × 10
    expect(r.penalidadTardanza).toBe(10);
    expect(r.neto).toBe(70); // 90 de pleno − 10 no pagados − 10 de penalidad
  });
  it('60 min con S/30/h: S/30 + S/30', () => {
    const r = horaDe(60, 30, 100);
    expect(r.penalidadTardanza).toBe(30);
    expect(r.pagoTrabajado).toBe(240);
    expect(r.neto).toBe(210);
  });
  it('proporcional: 10 y 20 min con S/12/h (0,20 por minuto)', () => {
    expect(horaDe(10, 12, 100).penalidadTardanza).toBe(2);
    expect(horaDe(20, 12, 100).penalidadTardanza).toBe(4);
    expect(horaDe(20, 12, 100).penalidadTardanzaDetalle).toEqual([{ fecha: '2026-11-02', minutos: 20, monto: 4 }]);
  });
  it('factor 0 = sin penalidad; 200 = el doble; defecto 100', () => {
    expect(horaDe(60, 10, 0).penalidadTardanza).toBe(0);
    expect(horaDe(60, 10, 0).penalidadTardanzaDetalle).toEqual([]);
    expect(horaDe(60, 10, 200).penalidadTardanza).toBe(20);
    expect(PENALIDAD_TARDANZA_PCT_DEFECTO).toBe(100);
  });
  it('dentro de la tolerancia no hay penalidad (lo decide calcularDiaPlanilla)', () => {
    const turno = turnoDe(810, 1350, 1050, 1080);
    const d = calcularDiaPlanilla({ jornada: 'x', estado: 'CUMPLIO', turno, marcas: [{ tipo: 'ENTRADA', minutos: 815, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1350, estado: 'VALIDA' }] }, 5);
    expect(penalidadTardanzaDia(d, 10, 100)).toBe(0);
    const tarde = calcularDiaPlanilla({ jornada: 'x', estado: 'TARDANZA', turno, marcas: [{ tipo: 'ENTRADA', minutos: 870, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: 1350, estado: 'VALIDA' }] }, 5);
    expect(tarde.tardanzaMin).toBe(60);
    expect(penalidadTardanzaDia(tarde, 10, 100)).toBe(10);
  });
  it('mensual (DIAS_HORAS 1500/24/9), por horas (PROGRAMADAS) y tarifa fija usan su valor hora', () => {
    const vhMensual = valorHoraPersona({ metodo: 'DIAS_HORAS', sueldoMensual: 1500 })!; // 6.9444…
    expect(horaDe(60, vhMensual, 100).penalidadTardanza).toBe(6.94);
    expect(horaDe(60, valorHoraPersona({ metodo: 'TARIFA_HORA', sueldoMensual: 0, tarifaHora: 15 })!, 100).penalidadTardanza).toBe(15);
    // PROGRAMADAS: sueldo 1000 ÷ 50 h = 20/h
    const r = calcularPlanilla({ ...base, penalidadTardanzaPct: 100, sueldoPeriodo: 1000, dias: [dia({ programadaMin: 3000, trabajadaMin: 1740, tardanzaMin: 60 })] });
    expect(r.penalidadTardanza).toBe(20);
  });
  it('la penalidad va en su propia línea: no se mezcla con adelantos ni consumos', () => {
    const r = horaDe(60, 10, 100, { adelantos: [5], consumos: [{ id: '1', monto: 3, cobrar: true }] });
    expect(r.descuentosPorCategoria).toEqual({ CONSUMO: 3, TARDANZA: 10 });
    expect(r.adelantos).toBe(5);
    expect(r.descuentos).toBe(0);
    expect(r.neto).toBe(80 - 3 - 10 - 5);
  });
});

describe('turno que cruza la medianoche (22:00-06:00) en planilla semanal', () => {
  const t = turnoDe(1320, 360); // salida = 06:00 del día siguiente
  const marcas = (e: number, s: number) => [{ tipo: 'ENTRADA', minutos: e, estado: 'VALIDA' }, { tipo: 'SALIDA', minutos: s, estado: 'VALIDA' }] as any;

  it('la jornada se paga completa (8 h) y se asigna a la fecha en que empezó el turno', () => {
    const d = calcularDiaPlanilla({ jornada: '2026-11-13', estado: 'CUMPLIO', turno: t, marcas: marcas(1320, 1800) }, 5);
    expect(d).toMatchObject({ jornada: '2026-11-13', programadaMin: 480, trabajadaMin: 480, tardanzaMin: 0, extraMin: 0 });
  });

  it('tardanza y salida anticipada también se miden pasada la medianoche', () => {
    const d = calcularDiaPlanilla({ jornada: '2026-11-13', estado: 'TARDANZA', turno: t, marcas: marcas(1340, 1790) }, 5);
    expect(d.tardanzaMin).toBe(20);
    expect(d.trabajadaMin).toBe(450);
  });

  it('una semana con 5 noches de 8 h suma 40 h en la planilla', () => {
    const dias = ['09', '10', '11', '12', '13'].map((n) => calcularDiaPlanilla({ jornada: `2026-11-${n}`, estado: 'CUMPLIO', turno: t, marcas: marcas(1320, 1800) }, 5));
    const r = calcularPlanilla({ ...base, modalidad: 'SEMANAL', sueldoPeriodo: 400, dias });
    expect(r.trabajadaMin).toBe(2400);
    expect(r.ganado).toBe(400);
  });
});

describe('descanso trabajado: se paga a valor hora normal, sin el 1,25 de la extra', () => {
  const vh = 1500 / 24 / 9; // 6,94 por hora
  const dia = (descansoTrabajado: boolean) =>
    ({ jornada: '2026-11-10', programadaMin: 0, trabajadaMin: 0, tardanzaMin: 0, salidaAnticipadaMin: 0, extraMin: 523, descansoTrabajado }) as any;
  it('523 min de descanso trabajado = 523/60 × valor hora (no × 1,25)', () => {
    expect(pagoDia(dia(true), vh, true, 1.25)).toBeCloseTo((523 / 60) * vh, 2);
  });
  it('la extra de un día con turno sigue pagando ×1,25', () => {
    expect(pagoDia(dia(false), vh, true, 1.25)).toBeCloseTo((523 / 60) * vh * 1.25, 2);
  });
});

describe('Extra por día (22/11): la falta no se compensa con la extra', () => {
  // Valor hora fijo S/ 10; semana: lunes falta (9 h), martes 9 h + 2 h extra
  const dias = [
    dia({ jornada: '2026-11-16', estado: 'FALTA', programadaMin: 540 }),
    dia({ jornada: '2026-11-17', programadaMin: 540, trabajadaMin: 540, extraMin: 120 }),
  ];
  const e = { ...base, dias, sueldoPeriodo: 0, valorHora: 10, multiplicadorExtra: 1.25 };
  it('la extra del día queda entera y aprobable; la falta no paga y no resta de la extra', () => {
    const r = calcularPlanilla({ ...e, extrasAprobadas: new Set(['2026-11-17']) });
    expect(r.extraMin).toBe(120);
    expect(r.extraAprobadaMin).toBe(120);
    expect(r.pagoTrabajado).toBe(90); // solo el martes, 9 h
    expect(r.pagoExtra).toBe(25); // 2 h × 10 × 1,25
    expect(r.ganado).toBe(115); // sin doble conteo
  });
  it('sin aprobar, la extra no suma', () => {
    expect(calcularPlanilla(e).ganado).toBe(90);
  });
});

describe('movimientosPlanilla', () => {
  it('suma exactamente el neto y cada línea cae en su día', () => {
    const entrada = {
      ...base,
      modalidad: 'SEMANAL' as const,
      sueldoPeriodo: 0,
      valorHora: 20.333,
      penalidadTardanzaPct: 100,
      multiplicadorExtra: 1.25,
      dias: [
        dia({ jornada: '2026-11-16', trabajadaMin: 480, extraMin: 60 }),
        dia({ jornada: '2026-11-17', trabajadaMin: 460, tardanzaMin: 20, extraMin: 30 }),
        dia({ jornada: '2026-11-18', trabajadaMin: 480, recargo: 2 }),
      ],
      extrasAprobadas: new Set(['2026-11-16']),
      consumos: [{ id: '1', monto: 7.5, cobrar: true }],
      lineasDescuento: [{ categoria: 'DANO', monto: 10 }, { categoria: 'PRESTAMO', monto: 33.33 }],
      bonos: [15],
      adelantos: [40],
    };
    const r = calcularPlanilla(entrada);
    const mov = movimientosPlanilla(
      entrada,
      {
        consumos: [{ fecha: '2026-11-17', monto: 7.5, cobrar: true }, { fecha: '2026-11-18', monto: 4, cobrar: false }],
        ajustes: [
          { tipo: 'DESCUENTO', fecha: '2026-11-17', monto: 10, motivo: 'Vaso roto', etiqueta: 'Daño' },
          { tipo: 'BONO', fecha: '2026-11-18', monto: 15, motivo: 'Buen trato' },
          { tipo: 'ADELANTO', fecha: '2026-11-18', monto: 40 },
        ],
        cuotas: [{ numero: 1, numCuotas: 3, monto: 33.33 }],
        recurrentes: [],
        vacacionesPagadas: [],
      },
      r.neto,
      r.valorHoraExacto,
    );
    expect(Math.round(mov.reduce((a, m) => a + m.monto, 0) * 100) / 100).toBe(r.neto);
    const en = (f: string | null) => mov.filter((m) => m.fecha === f).map((m) => m.concepto);
    expect(en('2026-11-16')).toEqual(['8 h trabajadas', 'Horas extra (1 h)']);
    expect(mov.find((m) => m.concepto.startsWith('Horas extra (30'))).toMatchObject({ tipo: 'INFO', monto: 0, detalle: 'Sin aprobar, no se paga' });
    expect(en('2026-11-17')).toEqual(expect.arrayContaining(['Tardanza de 20 min', 'Penalidad por tardanza', 'Consumo del personal', 'Descuento: Daño']));
    expect(mov.find((m) => m.fecha === '2026-11-18' && m.concepto.includes('trabajadas'))!.detalle).toBe('feriado ×2');
    expect(en('2026-11-18')).toEqual(expect.arrayContaining(['Bono', 'Adelanto']));
    expect(en(null)).toContain('Cuota 1 de 3 del préstamo');
  });
});

describe('horas extra a partir de X horas (modo planilla)', () => {
  const entrada = (dias: DiaPlanilla[], over: Record<string, unknown> = {}) => ({ ...base, sueldoPeriodo: 0, dias, valorHora: 10, multiplicadorExtra: 1.25, ...over });
  const d8 = (n: number, extraMin = 0, over: Partial<DiaPlanilla> = {}) => dia({ jornada: `2026-11-${String(n).padStart(2, '0')}`, programadaMin: 480, trabajadaMin: 480, extraMin, ...over });

  it('regresión: sin umbral (null o ausente) el resultado es el de siempre y los campos nuevos van en null/0', () => {
    const d = [dia({ programadaMin: 540, trabajadaMin: 540, extraMin: 60 })];
    const apr = calcularPlanilla(entrada(d, { valorHora: 8, extrasAprobadas: new Set(['2026-11-02']) }));
    expect(apr.pagoExtra).toBe(10);
    expect(apr.extraAprobadaMin).toBe(60);
    for (const h of [undefined, null]) {
      const r = calcularPlanilla(entrada(d, { valorHora: 8, horasExtraDesde: h }));
      expect(r.pagoExtra).toBe(0); // sin aprobar no se paga
      expect(r.ganado).toBe(72);
      expect([r.umbralExtraHoras, r.horasPeriodoMin, r.extraSobreUmbralMin, r.recargoExtra]).toEqual([null, 0, 0, 0]);
    }
    expect(calcularPlanilla(entrada(d, { valorHora: 8, horasExtraDesde: 0 })).umbralExtraHoras).toBeNull();
  });

  it('ejemplo real: 105.47 h dentro + 31.93 h fuera, valor hora 8.33, umbral 240 → 137.40 h × 8.33 y sin recargo ni aprobación', () => {
    const r = calcularPlanilla(entrada([dia({ programadaMin: 6328, trabajadaMin: 6328, extraMin: 1916 })], { valorHora: 8.33, horasExtraDesde: 240 }));
    expect(r.horasPeriodoMin).toBe(8244);
    expect(r.extraSobreUmbralMin).toBe(0);
    expect(r.recargoExtra).toBe(0);
    expect(r.extraAprobadaMin).toBe(1916);
    expect(r.ganado).toBe(redondear((8244 / 60) * 8.33 * 100));
    // lo mismo que la regla vieja con la extra aprobada a ×1
    expect(r.ganado).toBe(calcularPlanilla(entrada([dia({ programadaMin: 6328, trabajadaMin: 6328, extraMin: 1916 })], { valorHora: 8.33, multiplicadorExtra: 1, extrasAprobadas: new Set(['2026-11-02']) })).ganado);
  });

  it('exactamente en el umbral: sin recargo; un minuto más: recargo de ese minuto', () => {
    const justo = calcularPlanilla(entrada([d8(2, 0), d8(3, 0)], { horasExtraDesde: 16 }));
    expect([justo.horasPeriodoMin, justo.extraSobreUmbralMin, justo.recargoExtra, justo.ganado]).toEqual([960, 0, 0, 160]);
    const uno = calcularPlanilla(entrada([d8(2, 0), d8(3, 1)], { horasExtraDesde: 16 }));
    expect(uno.extraSobreUmbralMin).toBe(1);
    expect(uno.recargoExtra).toBe(0.04); // 1/60 × 10 × 0.25 = 0.0417
    expect(uno.ganado).toBe(160.21); // 160 + 1/60×10 (0.1667) + 0.04
  });

  it('sobre el umbral: ×1.25 solo sobre el exceso; las demás horas a valor normal', () => {
    // 3 días de 8 h + 2 h fuera del turno = 26 h; umbral 24 → exceso 2 h
    const r = calcularPlanilla(entrada([d8(2), d8(3), d8(4, 120)], { horasExtraDesde: 24 }));
    expect(r.horasPeriodoMin).toBe(1560);
    expect(r.extraSobreUmbralMin).toBe(120);
    expect(r.pagoTrabajado).toBe(240);
    expect(r.pagoExtra).toBe(20); // 2 h × 10 a ×1
    expect(r.recargoExtra).toBe(5); // 2 h × 10 × 0.25
    expect(r.ganado).toBe(265);
    expect(r.extraMin).toBe(120);
  });

  it('descanso trabajado y feriado: el descanso cuenta para el umbral y se paga sin aprobar; el feriado sigue con su recargo', () => {
    const d = [d8(2, 0, { recargo: 2 }), dia({ jornada: '2026-11-03', extraMin: 240, descansoTrabajado: true })];
    const r = calcularPlanilla(entrada(d, { horasExtraDesde: 10 }));
    expect(r.horasPeriodoMin).toBe(720);
    expect(r.pagoTrabajado).toBe(160); // 8 h × 10 × 2
    expect(r.pagoExtra).toBe(40);
    expect(r.extraSobreUmbralMin).toBe(120);
    expect(r.recargoExtra).toBe(5);
    expect(r.ganado).toBe(205);
  });

  it('las vacaciones no cuentan como horas del período', () => {
    const r = calcularPlanilla(entrada([d8(2, 0, { estado: 'VACACIONES' }), d8(3)], { horasExtraDesde: 8 }));
    expect(r.horasPeriodoMin).toBe(480);
    expect(r.recargoExtra).toBe(0);
  });

  it('la penalidad por tardanza no cambia', () => {
    const d = [d8(2, 60, { trabajadaMin: 450, tardanzaMin: 30 })];
    const normal = calcularPlanilla(entrada(d, { penalidadTardanzaPct: 100, extrasAprobadas: new Set(['2026-11-02']), multiplicadorExtra: 1 }));
    const plan = calcularPlanilla(entrada(d, { penalidadTardanzaPct: 100, horasExtraDesde: 240 }));
    expect(plan.penalidadTardanza).toBe(5);
    expect(plan.penalidadTardanza).toBe(normal.penalidadTardanza);
    expect(plan.neto).toBe(normal.neto);
  });

  it('SEMANAL: el umbral rige por período (cada semana se calcula aparte), no sobre la suma del mes', () => {
    const semana = (ini: number) => entrada([d8(ini), d8(ini + 1), d8(ini + 2)], { modalidad: 'SEMANAL', horasExtraDesde: 24 });
    const s1 = calcularPlanilla(semana(2));
    const s2 = calcularPlanilla(semana(9));
    expect([s1.recargoExtra, s2.recargoExtra]).toEqual([0, 0]); // 24 h c/u = umbral, aunque el mes sume 48 h
    expect(calcularPlanilla(entrada([d8(2), d8(3), d8(4), d8(9), d8(10), d8(11)], { horasExtraDesde: 24 })).recargoExtra).toBe(60); // mismo dato en un solo período sí rebasa
  });

  it('una jornada quitada (extraMin 0 en el pago) no paga ni recarga; el detalle la explica con sus minutos', () => {
    const quitada = entrada([d8(2), d8(3, 0), d8(4)], { horasExtraDesde: 24 });
    const r = calcularPlanilla(quitada);
    expect(r.recargoExtra).toBe(0); // 24 h = umbral: sin exceso
    expect(r.pagoExtra).toBe(0);
    const mov = movimientosPlanilla(quitada, { consumos: [], ajustes: [], cuotas: [], recurrentes: [], vacacionesPagadas: [], extrasQuitadas: new Map([['2026-11-03', 30]]) }, r.neto, r.valorHoraExacto);
    expect(mov.map((m) => m.concepto)).toEqual(expect.arrayContaining(['Horas extra quitadas (30 min)']));
    expect(mov.map((m) => m.concepto)).not.toEqual(expect.arrayContaining(['Horas fuera del turno (30 min)']));
    expect(redondear(mov.reduce((a, m) => a + m.monto, 0) * 100)).toBe(redondear(r.neto * 100));
  });

  it('el detalle por movimientos cierra con el neto y explica horas fuera del turno y recargo', () => {
    const e = entrada([d8(2), d8(3, 30), d8(4)], { horasExtraDesde: 24 });
    const r = calcularPlanilla(e);
    expect(r.recargoExtra).toBe(1.25); // 30 min sobre 24 h
    const mov = movimientosPlanilla(e, { consumos: [], ajustes: [], cuotas: [], recurrentes: [], vacacionesPagadas: [] }, r.neto, r.valorHoraExacto);
    expect(redondear(mov.reduce((a, m) => a + m.monto, 0) * 100)).toBe(redondear(r.neto * 100));
    expect(mov.map((m) => m.concepto)).toEqual(expect.arrayContaining(['Horas fuera del turno (30 min)', 'Recargo 25% por horas extra sobre 24 h (30 min)']));
    expect(mov.every((m) => m.concepto !== 'Ajuste por redondeo')).toBe(true);
  });
});

function redondear(n: number): number {
  return Math.round(n) / 100;
}

describe('descansos pagados (modo planilla)', () => {
  // Noviembre de 2026: domingos 1, 8, 15, 22 y 29. Cada día del período viene en `dias` (también FALTA, DESCANSO y sin turno).
  const nov = (over: (n: number) => Partial<DiaPlanilla> = () => ({})): DiaPlanilla[] =>
    Array.from({ length: 30 }, (_, i) => dia({ jornada: `2026-11-${String(i + 1).padStart(2, '0')}`, estado: 'DESCANSO', ...over(i + 1) }));
  const DOM = [1, 8, 15, 22, 29];
  const faltaDom = (n: number): Partial<DiaPlanilla> => (DOM.includes(n) ? { estado: 'FALTA', programadaMin: 420 } : {});
  const ent = (dias: DiaPlanilla[], over: Record<string, unknown> = {}) => ({ ...base, sueldoPeriodo: 0, dias, valorHora: 8.33, multiplicadorExtra: 1.25, horasExtraDesde: 240, descansosPagados: [0], ...over });
  const f = (n: number) => `2026-11-${String(n).padStart(2, '0')}`;

  it('regresión: sin umbral, con umbral y descansosPagados vacío o ausente = idéntico a hoy y campos en 0/[]', () => {
    const dias = nov(faltaDom);
    const hoy = calcularPlanilla(ent(dias, { descansosPagados: undefined }));
    for (const over of [{ horasExtraDesde: null }, { horasExtraDesde: undefined }, { descansosPagados: [] }]) {
      const r = calcularPlanilla(ent(dias, over));
      expect([r.descansosPagadosDias, r.descansosPagadosMin, r.pagoDescansos, r.ganado]).toEqual([[], 0, 0, 0]);
    }
    expect([hoy.descansosPagadosDias, hoy.pagoDescansos, hoy.ganado]).toEqual([[], 0, 0]);
    expect(movimientosPlanilla(ent(dias, { descansosPagados: [] }), { consumos: [], ajustes: [], cuotas: [], recurrentes: [], vacacionesPagadas: [] }, 0, 8.33)).toEqual([
      ...movimientosPlanilla(ent(dias, { descansosPagados: undefined }), { consumos: [], ajustes: [], cuotas: [], recurrentes: [], vacacionesPagadas: [] }, 0, 8.33),
    ]);
  });

  it('caso real Diana (noviembre 2026): 5 domingos con turno 7 h en FALTA → 5 × 7 h × 8.33 = S/ 291.55', () => {
    const r = calcularPlanilla(ent(nov(faltaDom)));
    expect(r.descansosPagadosDias).toEqual(DOM.map(f));
    expect(r.descansosPagadosMin).toBe(5 * 420);
    expect(r.pagoDescansos).toBe(291.55);
    expect(r.ganado).toBe(291.55);
    expect(r.horasPeriodoMin).toBe(0); // no cuentan para el umbral
    expect(r.penalidadTardanza).toBe(0);
    expect(r.neto).toBe(291.55);
  });

  it('un día con turno distinto usa SU turno; un día sin turno usa el promedio de los demás días con turno', () => {
    const dias = nov((n) => (n === 1 ? { estado: 'FALTA', programadaMin: 360 } : n === 8 ? { estado: 'FALTA', programadaMin: 480 } : n === 3 ? { programadaMin: 300, estado: 'FALTA' } : {}));
    const r = calcularPlanilla(ent(dias, { valorHora: 10 }));
    // 1 nov: 6 h; 8 nov: 8 h; resto (15, 22, 29) sin turno: promedio de 360, 480 y 300 = 380 min
    expect(r.descansosPagadosDias).toEqual(DOM.map(f));
    expect(r.descansosPagadosMin).toBe(360 + 480 + 3 * 380);
    expect(r.pagoDescansos).toBe(redondear(((360 + 480 + 3 * 380) / 60) * 10 * 100));
    // sin ningún día con turno: 0 y no aparece
    const nada = calcularPlanilla(ent(nov()));
    expect([nada.descansosPagadosDias, nada.pagoDescansos]).toEqual([[], 0]);
  });

  it('vacación en un domingo: se omite; los demás domingos se pagan con el promedio', () => {
    const dias = nov((n) => (n === 8 ? { estado: 'VACACIONES' as const, programadaMin: 420, trabajadaMin: 420 } : n === 1 ? { estado: 'FALTA', programadaMin: 420 } : {}));
    const r = calcularPlanilla(ent(dias));
    expect(r.descansosPagadosDias).not.toContain(f(8));
    expect(r.descansosPagadosDias).toEqual([f(1), f(15), f(22), f(29)]);
  });

  it('trabajó el domingo: descanso pagado Y sus horas trabajadas como siempre (a valor hora normal)', () => {
    const dias = nov((n) => (n === 8 ? { estado: 'CUMPLIO', programadaMin: 420, trabajadaMin: 420, extraMin: 60 } : {}));
    const r = calcularPlanilla(ent(dias, { valorHora: 10 }));
    expect(r.descansosPagadosDias).toEqual(DOM.map(f));
    expect(r.pagoDescansos).toBe(redondear((420 / 60) * 10 * 5 * 100));
    expect(r.horasPeriodoMin).toBe(480); // solo lo trabajado, sin el descanso
    expect(r.ganado).toBe(redondear(((420 / 60) * 10 * 5 + 70 + 10) * 100)); // descansos + 7 h trabajadas + 1 h fuera del turno
  });

  it('el descanso no entra en el umbral: H sigue siendo lo trabajado y el recargo solo del exceso real', () => {
    const dias = nov((n) => (n <= 3 ? { programadaMin: 480, trabajadaMin: 480 } : n === 4 ? { estado: 'FALTA', programadaMin: 480 } : {}));
    const r = calcularPlanilla(ent(dias, { valorHora: 10, horasExtraDesde: 24, descansosPagados: [0] }));
    expect(r.horasPeriodoMin).toBe(1440);
    expect(r.extraSobreUmbralMin).toBe(0);
    expect(r.pagoDescansos).toBe(redondear((480 / 60) * 10 * 5 * 100)); // 1 nov (trabajó) + 8, 15, 22, 29
  });

  it('SEMANAL: un descanso por semana; MENSUAL con varios días de la semana', () => {
    const sem = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'].map((j) => dia({ jornada: j, estado: j === '2026-11-08' ? 'FALTA' : 'CUMPLIO', programadaMin: 420, trabajadaMin: j === '2026-11-08' ? 0 : 420 }));
    const r = calcularPlanilla(ent(sem, { modalidad: 'SEMANAL', valorHora: 10, horasExtraDesde: 48 }));
    expect(r.descansosPagadosDias).toEqual(['2026-11-08']);
    expect(r.pagoDescansos).toBe(70);
    const dos = calcularPlanilla(ent(nov((n) => ({ programadaMin: 420, estado: 'FALTA' as const })), { valorHora: 10, descansosPagados: [0, 6] }));
    expect(dos.descansosPagadosDias).toHaveLength(9); // 5 domingos + 4 sábados (7, 14, 21, 28)
    expect(dos.pagoDescansos).toBe(630);
  });

  it('línea de detalle «Descanso pagado · dom 8 nov (7 h)» y el neto cierra exacto', () => {
    const e = ent(nov(faltaDom));
    const r = calcularPlanilla(e);
    const mov = movimientosPlanilla(e, { consumos: [], ajustes: [], cuotas: [], recurrentes: [], vacacionesPagadas: [] }, r.neto, r.valorHoraExacto);
    const l = mov.find((m) => m.concepto === 'Descanso pagado · dom 8 nov (7 h)');
    expect(l).toMatchObject({ fecha: '2026-11-08', tipo: 'INGRESO', monto: 58.31, detalle: 'Descanso semanal pagado' });
    expect(mov.filter((m) => m.concepto.startsWith('Descanso pagado'))).toHaveLength(5);
    expect(redondear(mov.reduce((a, m) => a + m.monto, 0) * 100)).toBe(redondear(r.neto * 100));
    // si trabajó ese día, la nota lo dice
    const e2 = ent(nov((n) => (n === 8 ? { programadaMin: 420, trabajadaMin: 420 } : {})));
    const m2 = movimientosPlanilla(e2, { consumos: [], ajustes: [], cuotas: [], recurrentes: [], vacacionesPagadas: [] }, calcularPlanilla(e2).neto, 8.33);
    expect(m2.find((m) => m.concepto.startsWith('Descanso pagado · dom 8'))!.detalle).toContain('además trabajó');
  });

  it('valor hora vigente del día (valorHora por día) se respeta en el descanso', () => {
    const r = calcularPlanilla(ent(nov((n) => (n === 8 ? { estado: 'FALTA' as const, programadaMin: 420, valorHora: 20 } : {})), { valorHora: 10 }));
    expect(r.descansosPagadosDias).toEqual(DOM.map(f));
    expect(r.pagoDescansos).toBe(redondear((420 / 60) * (20 + 10 * 4) * 100)); // 8 nov a 20; los otros 4 con promedio (420) a 10
  });
});

describe('segundo tramo de la hora extra (35 %)', () => {
  const dia = (extraMin: number) => ({ jornada: '2026-12-01', estado: 'CUMPLIO', programadaMin: 480, trabajadaMin: 480, extraMin, tardanzaMin: 0, salidaAnticipadaMin: 0 }) as any;
  it('apagado: todo al multiplicador normal; con tramo, desde la hora 3 a ×1.35', () => {
    // 3 h extra a valor hora 10: sin tramo 3×10×1.25 = 37.50; con tramo 2×10×1.25 + 1×10×1.35 = 38.50
    expect(pagoExtraDia(dia(180), 10, 1.25)).toBeCloseTo(37.5, 2);
    expect(pagoExtraDia(dia(180), 10, 1.25, null)).toBeCloseTo(37.5, 2);
    expect(pagoExtraDia(dia(180), 10, 1.25, { mult: 1.35, desdeMin: 120 })).toBeCloseTo(38.5, 2);
  });
  it('hasta 2 h no toca el tramo y tramoExtraDe lo apaga con 0', () => {
    expect(pagoExtraDia(dia(90), 10, 1.25, { mult: 1.35, desdeMin: 120 })).toBeCloseTo(18.75, 2);
    expect(tramoExtraDe({ multiplicadorExtra35: 1.35, extra35DesdeMin: 0 })).toBeNull();
    expect(tramoExtraDe({ multiplicadorExtra35: 1.35, extra35DesdeMin: 120 })).toEqual({ mult: 1.35, desdeMin: 120 });
  });
});

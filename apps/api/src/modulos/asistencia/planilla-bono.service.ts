import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../comun/prisma/prisma.service';
import { AsistenciaService } from './asistencia.service';
import { BonoRendimientoService } from './bono-rendimiento.service';
import { LineaPropina, lineasDePersona, repartirDias, totalLineas } from './planilla-propinas.calculo';

const fechaDb = (iso: string) => new Date(`${iso}T00:00:00Z`);
const isoDe = (d: Date) => d.toISOString().slice(0, 10);
const sumarUnDia = (iso: string) => isoDe(new Date(fechaDb(iso).getTime() + 86_400_000));

export interface BonoPeriodo {
  total: number;
  lineas: Array<LineaPropina & { nivel: string | null }>;
}

/**
 * Bono por rendimiento en la planilla: el bono total de cada día (ya definitivo) se reparte entre TODOS los que marcaron
 * asistencia ese día, según sus horas netas (como las propinas, pero sin excluir a nadie). Lo pagado queda registrado por día.
 */
@Injectable()
export class PlanillaBonoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly asistencia: AsistenciaService,
    private readonly bono: BonoRendimientoService,
  ) {}

  async repartoDelRango(desde: string, hasta: string, diasPagados: string[] = [], ahora = new Date()) {
    await this.bono.fijarDiasCerrados(desde, hasta);
    const filas = await this.prisma.bonoRendimientoDia.findMany({ where: { fecha: { gte: fechaDb(desde), lte: fechaDb(hasta) } } });
    const totales = filas.map((f) => ({ fecha: isoDe(f.fecha), total: Number(f.bono_total) }));
    const mapa = new Set(totales.map((t) => t.fecha));
    // Un día ya pagado sin resultado (se borró) igual entra con 0 para poder restar lo pagado
    for (const f of diasPagados) if (!mapa.has(f) && f >= desde && f <= hasta) totales.push({ fecha: f, total: 0 });
    const conBono = new Set(totales.filter((t) => t.total !== 0).map((t) => t.fecha));
    if (!conBono.size) return { dias: repartirDias(totales, {}), nivel: new Map<string, string | null>() };
    const horasDia = await this.asistencia.horasNetasPorDia(desde, hasta, conBono, ahora);
    return { dias: repartirDias(totales, horasDia), nivel: new Map(filas.map((f) => [isoDe(f.fecha), f.nivel_nombre])) };
  }

  async yaPagado(partyId: bigint) {
    const filas = await this.prisma.planillaBonoDia.findMany({ where: { party_id: partyId }, select: { fecha: true, monto_pagado: true } });
    const pagado = new Map<string, number>();
    for (const f of filas) pagado.set(isoDe(f.fecha), Math.round(((pagado.get(isoDe(f.fecha)) ?? 0) + Number(f.monto_pagado)) * 100) / 100);
    return pagado;
  }

  async dePersona(partyId: bigint, periodo: { desde: string; hasta: string }, ahora = new Date()): Promise<BonoPeriodo> {
    if (!(await this.bono.activo())) return { total: 0, lineas: [] };
    const pagado = await this.yaPagado(partyId);
    const desde = [...pagado.keys()].reduce((m, f) => (f < m ? f : m), periodo.desde);
    const { dias, nivel } = await this.repartoDelRango(desde, periodo.hasta, [...pagado.keys()], ahora);
    const lineas = lineasDePersona(dias, Number(partyId), periodo, pagado, new Set()).map((l) => ({ ...l, nivel: nivel.get(l.fecha) ?? null }));
    return { total: totalLineas(lineas), lineas };
  }

  async registrarPago(tx: any, partyId: bigint, periodoId: bigint, periodo: { desde: string; hasta: string }, lineas: LineaPropina[]) {
    const porFecha = new Map(lineas.map((l) => [l.fecha, l.monto]));
    const fechas = new Set<string>(porFecha.keys());
    for (let f = periodo.desde; f <= periodo.hasta; f = sumarUnDia(f)) fechas.add(f);
    await tx.planillaBonoDia.createMany({
      data: [...fechas].map((f) => ({ party_id: partyId, fecha: fechaDb(f), monto_pagado: porFecha.get(f) ?? 0, planilla_periodo_id: periodoId })),
    });
  }

  liberarPago(tx: any, periodoId: bigint) {
    return tx.planillaBonoDia.deleteMany({ where: { planilla_periodo_id: periodoId } });
  }
}

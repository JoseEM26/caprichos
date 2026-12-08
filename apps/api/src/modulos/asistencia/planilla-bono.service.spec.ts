import { PlanillaBonoService } from './planilla-bono.service';

const dia = (f: string, bono: number, nivel = 'Gold') => ({ fecha: new Date(`${f}T00:00:00Z`), bono_total: bono, nivel_nombre: nivel });

function armar(filas: any[], pagado: any[] = []) {
  const prisma: any = {
    bonoRendimientoDia: { findMany: jest.fn().mockResolvedValue(filas) },
    planillaBonoDia: { findMany: jest.fn().mockResolvedValue(pagado), createMany: jest.fn() },
  };
  // Ana 6 h y Beto 2 h el 07/12; el ADMIN también cuenta si marcó
  const asistencia: any = { horasNetasPorDia: jest.fn().mockResolvedValue({ '2026-12-07': [{ partyId: 1, horas: 6 }, { partyId: 2, horas: 2 }] }) };
  const bono: any = { fijarDiasCerrados: jest.fn(), activo: jest.fn().mockResolvedValue(true) };
  return { prisma, asistencia, bono, svc: new PlanillaBonoService(prisma, asistencia, bono) };
}
const periodo = { desde: '2026-12-07', hasta: '2026-12-13' };

describe('PlanillaBonoService', () => {
  it('reparte el bono del día entre todos los que marcaron, según sus horas', async () => {
    const { svc } = armar([dia('2026-12-07', 120)]);
    const a = await svc.dePersona(1n, periodo);
    const b = await svc.dePersona(2n, periodo);
    expect(a.total).toBe(90);
    expect(b.total).toBe(30);
    expect(a.lineas[0].nivel).toBe('Gold');
  });

  it('bono apagado: la planilla no suma nada ni fija días', async () => {
    const { svc, bono } = armar([dia('2026-12-07', 120)]);
    bono.activo.mockResolvedValue(false);
    expect(await svc.dePersona(1n, periodo)).toEqual({ total: 0, lineas: [] });
    expect(bono.fijarDiasCerrados).not.toHaveBeenCalled();
  });
  it('no paga dos veces un día ya pagado y fija antes los días con caja cerrada', async () => {
    const { svc, bono } = armar([dia('2026-12-07', 120)], [{ fecha: new Date('2026-12-07T00:00:00Z'), monto_pagado: 90 }]);
    const a = await svc.dePersona(1n, periodo);
    expect(a.total).toBe(0);
    expect(bono.fijarDiasCerrados).toHaveBeenCalled();
  });

  it('un día sin bono no genera líneas', async () => {
    const { svc } = armar([dia('2026-12-07', 0, '')]);
    expect((await svc.dePersona(1n, periodo)).lineas).toEqual([]);
  });

  it('registrarPago deja una fila por cada día del período (0 si no hubo)', async () => {
    const { svc, prisma } = armar([]);
    const tx = { planillaBonoDia: prisma.planillaBonoDia };
    await svc.registrarPago(tx, 1n, 5n, periodo, [{ fecha: '2026-12-07', monto: 90 } as any]);
    const data = prisma.planillaBonoDia.createMany.mock.calls[0][0].data;
    expect(data).toHaveLength(7);
    expect(data.find((d: any) => d.fecha.toISOString().startsWith('2026-12-07')).monto_pagado).toBe(90);
  });
});

import { BonoRendimientoService } from './bono-rendimiento.service';

const niveles = [{ nombre: 'Gold', ventaMinima: 2000, bono: 60 }, { nombre: 'Platinum', ventaMinima: 2500, bono: 120 }, { nombre: 'Diamond', ventaMinima: 3000, bono: 200 }];
const fila = (id: number, dias: number[], fechas: string[] = []) => ({
  id: BigInt(id), nombre: `E${id}`, dias_semana: dias, fechas: fechas.map((f) => new Date(`${f}T00:00:00Z`)), activo: true,
  niveles: niveles.map((n, i) => ({ orden: i + 1, nombre: n.nombre, venta_minima: n.ventaMinima, bono: n.bono })),
});
const usuario: any = { partyId: 1n };

function armar(escalas: any[], suma = 2600, activo = true) {
  const prisma: any = {
    parametro: { findUnique: jest.fn().mockResolvedValue({ valor: { activo, desde: null } }), upsert: jest.fn().mockResolvedValue({}) },
    bonoEscala: { findMany: jest.fn().mockResolvedValue(escalas), create: jest.fn().mockResolvedValue(fila(9, [0])) },
    pedido: { aggregate: jest.fn().mockResolvedValue({ _sum: { total: suma } }) },
  };
  return { prisma, svc: new BonoRendimientoService(prisma) };
}

describe('BonoRendimientoService', () => {
  it('estado: lunes con 2,600 vendidos está en Platinum y falta 400 para Diamond', async () => {
    const { svc, prisma } = armar([fila(1, [1, 2, 3, 4, 5])]);
    const e = await svc.estado('2026-12-07');
    expect(e.nivel?.nombre).toBe('Platinum');
    expect(e.falta).toBe(400);
    expect(prisma.pedido.aggregate.mock.calls[0][0].where).toMatchObject({ es_personal: false, estado: { notIn: ['ANULADO', 'RECHAZADO'] } });
  });

  it('estado: un día sin escala no consulta las ventas', async () => {
    const { svc, prisma } = armar([fila(1, [1])]);
    const e = await svc.estado('2026-12-13');
    expect(e.escala).toBeNull();
    expect(prisma.pedido.aggregate).not.toHaveBeenCalled();
  });

  it('crear: rechaza un día que ya está en otra escala activa', async () => {
    const { svc } = armar([fila(1, [1, 2, 3, 4, 5])]);
    await expect(svc.crear({ nombre: 'Otra', diasSemana: [5, 6], fechas: [], niveles }, usuario)).rejects.toMatchObject({ response: { codigo: 'ESCALA_REPETIDA' } });
  });

  it('crear: rechaza niveles desordenados y acepta una escala libre', async () => {
    const { svc, prisma } = armar([fila(1, [1])]);
    await expect(svc.crear({ nombre: 'X', diasSemana: [0], fechas: [], niveles: [niveles[1], niveles[0]] }, usuario)).rejects.toMatchObject({ response: { codigo: 'NIVELES_INVALIDOS' } });
    await svc.crear({ nombre: 'Domingo', diasSemana: [0], fechas: [], niveles }, usuario);
    expect(prisma.bonoEscala.create).toHaveBeenCalled();
  });
});

describe('metaEnVivo', () => {
  const ahora = new Date('2026-12-07T17:00:00Z');
  it('quien no marcó hoy no ve nada', async () => {
    const { svc, prisma } = armar([fila(1, [1])]);
    prisma.asistenciaMarca = { findFirst: jest.fn().mockResolvedValue(null) };
    expect(await svc.metaEnVivo(5n, ahora)).toEqual({ visible: false });
  });
  it('quien marcó ve el nivel y lo que falta, sin la venta ni los montos', async () => {
    const { svc, prisma } = armar([fila(1, [1])], 2100);
    prisma.asistenciaMarca = { findFirst: jest.fn().mockResolvedValue({ id: 1n }) };
    const r: any = await svc.metaEnVivo(5n, ahora);
    // el personal recibe las banderas sin montos ni venta
    expect(r).toEqual({
      visible: true, simulado: false, nivel: 'Gold', siguiente: 'Platinum', falta: 400, porcentaje: 84, avanceBarra: 40,
      niveles: [{ nombre: 'Gold', alcanzado: true }, { nombre: 'Platinum', alcanzado: false }, { nombre: 'Diamond', alcanzado: false }],
    });
  });
  it('apagado (por defecto, sin parámetro): no hay meta aunque haya escala y asistencia', async () => {
    const { svc, prisma } = armar([fila(1, [1])], 2100);
    prisma.parametro.findUnique = jest.fn().mockResolvedValue(null);
    prisma.asistenciaMarca = { findFirst: jest.fn().mockResolvedValue({ id: 1n }) };
    expect(await svc.activo()).toBe(false);
    expect(await svc.metaEnVivo(5n, ahora)).toEqual({ visible: false });
  });
  it('modos: prender o simular guardan desde hoy, apagar conserva la fecha; solo PRENDIDO cuenta como activo', async () => {
    const { svc, prisma } = armar([fila(1, [1])], 2100, false);
    const u: any = { partyId: 1n };
    const r = await svc.cambiarModo('PRENDIDO', u);
    expect(r).toMatchObject({ modo: 'PRENDIDO', activo: true });
    expect(r.desde).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(prisma.parametro.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { valor: { modo: 'PRENDIDO', desde: r.desde } } }));
    prisma.parametro.findUnique = jest.fn().mockResolvedValue({ valor: { modo: 'PRENDIDO', desde: '2026-12-01' } });
    expect(await svc.cambiarModo('APAGADO', u)).toEqual({ modo: 'APAGADO', activo: false, desde: '2026-12-01' });
    prisma.parametro.findUnique = jest.fn().mockResolvedValue({ valor: { modo: 'SIMULADO', desde: '2026-12-01' } });
    expect(await svc.activo()).toBe(false);
    expect((await svc.interruptor()).modo).toBe('SIMULADO');
  });
  it('simulado: muestra los días como SIMULADO sin escribir nada ni fijar días, y sin meta para el personal', async () => {
    const { svc, prisma } = armar([fila(1, [0, 1, 2, 3, 4, 5, 6])], 2600);
    prisma.parametro.findUnique = jest.fn().mockResolvedValue({ valor: { modo: 'SIMULADO', desde: '2000-01-01' } });
    prisma.bonoEscala.findFirst = jest.fn().mockResolvedValue({ creado_en: new Date('2026-12-01T12:00:00Z') });
    prisma.caja = { findMany: jest.fn().mockResolvedValue([{ fecha: new Date('2026-12-07T00:00:00Z') }]) };
    prisma.bonoRendimientoDia = { findMany: jest.fn().mockResolvedValue([]), createMany: jest.fn() };
    prisma.asistenciaMarca = { findFirst: jest.fn().mockResolvedValue({ id: 1n }) };
    const dias: any[] = await svc.dias('2026-12-07', '2026-12-07');
    expect(dias[0]).toMatchObject({ estado: 'SIMULADO', nivel: 'Platinum', venta: 2600, bono: 120 });
    expect(prisma.bonoRendimientoDia.createMany).not.toHaveBeenCalled();
    // el personal no ve nada; el administrador sí, con la marca simulado y el avance (2,600 de 3,000 = 86 %)
    expect(await svc.metaEnVivo(5n, ahora)).toEqual({ visible: false });
    expect(await svc.metaEnVivo(1n, ahora, true)).toEqual({
      visible: true, simulado: true, nivel: 'Platinum', siguiente: 'Diamond', falta: 400, porcentaje: 86, avanceBarra: 73, venta: 2600,
      niveles: [{ nombre: 'Gold', alcanzado: true, ventaMinima: 2000, bono: 60 }, { nombre: 'Platinum', alcanzado: true, ventaMinima: 2500, bono: 120 }, { nombre: 'Diamond', alcanzado: false, ventaMinima: 3000, bono: 200 }],
    });
    await expect(svc.forzarDia('2026-12-01', 'motivo de prueba largo', { partyId: 1n } as any)).rejects.toMatchObject({ response: { codigo: 'BONO_NO_PRENDIDO' } });
  });
});

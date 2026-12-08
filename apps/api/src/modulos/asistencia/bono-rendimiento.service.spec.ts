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
    expect(r).toEqual({ visible: true, nivel: 'Gold', siguiente: 'Platinum', falta: 400 });
  });
  it('apagado (por defecto, sin parámetro): no hay meta aunque haya escala y asistencia', async () => {
    const { svc, prisma } = armar([fila(1, [1])], 2100);
    prisma.parametro.findUnique = jest.fn().mockResolvedValue(null);
    prisma.asistenciaMarca = { findFirst: jest.fn().mockResolvedValue({ id: 1n }) };
    expect(await svc.activo()).toBe(false);
    expect(await svc.metaEnVivo(5n, ahora)).toEqual({ visible: false });
  });
  it('prender guarda desde hoy (no paga lo vendido mientras estuvo apagado) y apagar conserva la fecha', async () => {
    const { svc, prisma } = armar([fila(1, [1])], 2100, false);
    const u: any = { partyId: 1n };
    const r = await svc.cambiarActivo(true, u);
    expect(r.activo).toBe(true);
    expect(r.desde).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(prisma.parametro.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: { valor: { activo: true, desde: r.desde } } }));
    prisma.parametro.findUnique = jest.fn().mockResolvedValue({ valor: { activo: true, desde: '2026-12-01' } });
    expect(await svc.cambiarActivo(false, u)).toEqual({ activo: false, desde: '2026-12-01' });
  });
});

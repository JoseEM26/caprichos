import { clientesQueCumplenHoyVisibles } from './cumple-cliente.util';

// Hoy en Lima: 5 de diciembre de 2026 (12:00 Lima = 17:00 UTC)
const AHORA = new Date('2026-12-05T17:00:00Z');
const MOZO = { partyId: 50n, rol: 'MOZO', roles: ['MOZO'], debeCambiar: false };

function prismaFalso(opts: {
  personas?: { party_id: bigint; cumple_dia: number | null; cumple_mes: number | null }[];
  cuenta?: { id: bigint } | null;
  permisosRol?: string[];
  permisosExtra?: { modulo: string; accion: string }[];
}) {
  const personas = opts.personas ?? [];
  return {
    person: {
      findMany: jest.fn(async ({ where }: any) => personas.filter((p) => where.party_id.in.includes(p.party_id))),
    },
    userAccount: { findUnique: jest.fn(async () => opts.cuenta ?? null) },
    rolPermiso: {
      findMany: jest.fn(async () =>
        (opts.permisosRol ?? []).map((r) => ({ permiso: { modulo: r.split('/')[0], accion: r.split('/')[1] } })),
      ),
    },
    userAccountPermiso: { findMany: jest.fn(async () => opts.permisosExtra ?? []) },
  } as any;
}

describe('clientesQueCumplenHoyVisibles', () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(AHORA));
  afterEach(() => jest.useRealTimers());

  const conPermiso = { cuenta: { id: 1n }, permisosRol: ['cortesias/dar'] };

  it('devuelve solo los partys que cumplen hoy, con una consulta de personas', async () => {
    const prisma = prismaFalso({
      ...conPermiso,
      personas: [
        { party_id: 1n, cumple_dia: 5, cumple_mes: 12 },
        { party_id: 2n, cumple_dia: 6, cumple_mes: 12 },
        { party_id: 3n, cumple_dia: null, cumple_mes: null },
      ],
    });
    const r = await clientesQueCumplenHoyVisibles(prisma, MOZO, [1n, 2n, 3n, null, 1n]);
    expect([...r]).toEqual(['1']);
    expect(prisma.person.findMany).toHaveBeenCalledTimes(1);
  });

  it('sin party no consulta nada', async () => {
    const prisma = prismaFalso(conPermiso);
    expect((await clientesQueCumplenHoyVisibles(prisma, MOZO, [null, undefined])).size).toBe(0);
    expect(prisma.person.findMany).not.toHaveBeenCalled();
  });

  it('cumpleaños mañana no cuenta', async () => {
    const prisma = prismaFalso({ ...conPermiso, personas: [{ party_id: 7n, cumple_dia: 6, cumple_mes: 12 }] });
    expect((await clientesQueCumplenHoyVisibles(prisma, MOZO, [7n])).size).toBe(0);
  });

  it('29/02 se celebra el 28/02 en años no bisiestos', async () => {
    jest.setSystemTime(new Date('2027-02-28T17:00:00Z'));
    const prisma = prismaFalso({ ...conPermiso, personas: [{ party_id: 9n, cumple_dia: 29, cumple_mes: 2 }] });
    expect([...(await clientesQueCumplenHoyVisibles(prisma, MOZO, [9n]))]).toEqual(['9']);
  });

  it('29/02 en año bisiesto no se celebra el 28/02', async () => {
    jest.setSystemTime(new Date('2028-02-28T17:00:00Z'));
    const prisma = prismaFalso({ ...conPermiso, personas: [{ party_id: 9n, cumple_dia: 29, cumple_mes: 2 }] });
    expect((await clientesQueCumplenHoyVisibles(prisma, MOZO, [9n])).size).toBe(0);
  });

  it('sin permiso cortesias/dar: vacío aunque cumpla hoy', async () => {
    const prisma = prismaFalso({
      cuenta: { id: 1n },
      permisosRol: ['cortesias/ver'],
      personas: [{ party_id: 1n, cumple_dia: 5, cumple_mes: 12 }],
    });
    expect((await clientesQueCumplenHoyVisibles(prisma, MOZO, [1n])).size).toBe(0);
  });

  it('permiso cortesias/dar extra vigente cuenta como permiso', async () => {
    const prisma = prismaFalso({
      cuenta: { id: 1n },
      permisosExtra: [{ modulo: 'cortesias', accion: 'dar' }],
      personas: [{ party_id: 1n, cumple_dia: 5, cumple_mes: 12 }],
    });
    expect([...(await clientesQueCumplenHoyVisibles(prisma, MOZO, [1n]))]).toEqual(['1']);
  });

  it('sin usuario: vacío', async () => {
    const prisma = prismaFalso({ ...conPermiso, personas: [{ party_id: 1n, cumple_dia: 5, cumple_mes: 12 }] });
    expect((await clientesQueCumplenHoyVisibles(prisma, undefined, [1n])).size).toBe(0);
  });
});

describe('diasParaCumpleanos', () => {
  const { diasParaCumpleanos } = require('../../comun/fechas-lima');
  it('hoy 0, mañana 1, a 7 días 7; más lejos o ya pasado: null; sin dato: null', () => {
    expect(diasParaCumpleanos(5, 12, '2026-12-05')).toBe(0);
    expect(diasParaCumpleanos(6, 12, '2026-12-05')).toBe(1);
    expect(diasParaCumpleanos(12, 12, '2026-12-05')).toBe(7);
    expect(diasParaCumpleanos(13, 12, '2026-12-05')).toBeNull();
    expect(diasParaCumpleanos(4, 12, '2026-12-05')).toBeNull();
    expect(diasParaCumpleanos(null, 12, '2026-12-05')).toBeNull();
  });
  it('cruza el fin de año y el 29/02 se celebra el 28/02 en año no bisiesto', () => {
    expect(diasParaCumpleanos(2, 1, '2026-12-30')).toBe(3);
    expect(diasParaCumpleanos(29, 2, '2027-02-27')).toBe(1);
  });
});

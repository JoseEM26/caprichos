// Como el resto de specs: el gateway arrastra @nestjs/jwt (ESM), que Jest no carga.
jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));

import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { CumpleanosSaludoService, SALUDO_CORTESIA_POR_DEFECTO, SALUDO_POR_DEFECTO } from './cumpleanos-saludo.service';
import { EscritorioOperativoService } from './escritorio-operativo.service';

const ahora = new Date('2026-12-05T15:00:00Z'); // 10:00 en Lima, 5 de diciembre
const usuario: any = { partyId: 1n, rol: 'MOZO', roles: ['MOZO'] };

function montar(opts: {
  cumpleHoy?: boolean;
  cumple?: { dia: number; mes: number };
  esCliente?: boolean;
  telefono?: string | null;
  chat?: { id: bigint; telefono: string; party_id: bigint | null } | null;
  entrante?: boolean;
  parametros?: Record<string, unknown>;
}) {
  const persona = opts.cumple
    ? { nombres: 'Rosa Elena', cumple_dia: opts.cumple.dia, cumple_mes: opts.cumple.mes }
    : { nombres: 'Rosa Elena', cumple_dia: opts.cumpleHoy === false ? 1 : 5, cumple_mes: opts.cumpleHoy === false ? 1 : 12 };
  const prisma: any = {
    partyRole: {
      findFirst: jest.fn(async () =>
        opts.esCliente === false ? null : { party: { persona, cuentaCliente: { telefono: opts.telefono === undefined ? '987654321' : opts.telefono } } },
      ),
    },
    parametro: {
      findUnique: jest.fn(async ({ where }: any) => (where.clave in (opts.parametros ?? {}) ? { valor: (opts.parametros ?? {})[where.clave] } : null)),
      upsert: jest.fn(async () => ({})),
    },
    conversacion: { findMany: jest.fn(async () => (opts.chat ? [opts.chat] : [])) },
    whatsappMensaje: { findMany: jest.fn(async () => (opts.entrante ? [{ conversacion_id: opts.chat?.id }] : [])) },
    $transaction: jest.fn(async (ops: any[]) => ops),
  };
  const mensajes: any = { enviar: jest.fn(async () => ({})) };
  const auditoria: any = { registrar: jest.fn(async () => undefined) };
  return { servicio: new CumpleanosSaludoService(prisma, mensajes, auditoria), prisma, mensajes, auditoria };
}

const chatPorParty = { id: 77n, telefono: 'wa-user:abc123', party_id: 20n };

describe('Saludo de cumpleaños', () => {
  it('por chat con ventana abierta envía por WhatsApp, con cortesía, sin guardar el celular en la auditoría', async () => {
    const { servicio, mensajes, auditoria } = montar({ chat: chatPorParty, entrante: true });
    const r = await servicio.saludar('20', true, usuario, undefined, ahora);
    expect(r).toEqual({ canal: 'SISTEMA', enviado: true });
    expect(mensajes.enviar).toHaveBeenCalledWith('77', expect.stringContaining('Rosa'), usuario, undefined);
    expect(mensajes.enviar.mock.calls[0][1]).toContain('cortesía');
    const audit = JSON.stringify(auditoria.registrar.mock.calls[0][0], (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
    expect(audit).toContain('SALUDO_CUMPLEANOS');
    expect(audit).not.toContain('987654321');
    expect(audit).not.toContain('Feliz');
  });

  it('sin ventana abierta con celular devuelve enlace wa.me y no envía nada', async () => {
    const { servicio, mensajes } = montar({ chat: chatPorParty, entrante: false });
    const r: any = await servicio.saludar('20', false, usuario, undefined, ahora);
    expect(r.canal).toBe('WA_ME');
    expect(r.url.startsWith('https://wa.me/51987654321?text=')).toBe(true);
    expect(decodeURIComponent(r.url)).toContain('¡Hola Rosa!');
    expect(decodeURIComponent(r.url)).toContain(SALUDO_POR_DEFECTO.slice(SALUDO_POR_DEFECTO.indexOf('Feliz')));
    expect(mensajes.enviar).not.toHaveBeenCalled();
  });

  it('sin chat ni celular responde 409 SIN_CONTACTO', async () => {
    const { servicio, mensajes } = montar({ chat: null, telefono: null });
    await expect(servicio.saludar('20', true, usuario, undefined, ahora)).rejects.toBeInstanceOf(ConflictException);
    await expect(servicio.saludar('20', true, usuario, undefined, ahora)).rejects.toMatchObject({ response: { codigo: 'SIN_CONTACTO' } });
    expect(mensajes.enviar).not.toHaveBeenCalled();
  });

  it('solo se saluda el día de su cumpleaños', async () => {
    const { servicio } = montar({ cumpleHoy: false, chat: chatPorParty, entrante: true });
    await expect(servicio.saludar('20', false, usuario, undefined, ahora)).rejects.toMatchObject({ response: { codigo: 'NO_ES_CUMPLEANOS_HOY' } });
  });

  it('permite saludar hasta 7 días antes con el texto anticipado, que dice cuándo es', async () => {
    const { servicio } = montar({ cumple: { dia: 6, mes: 12 }, telefono: '987654321' });
    const r: any = await servicio.saludar('20', true, usuario, undefined, ahora);
    const texto = decodeURIComponent(r.url);
    expect(texto).toContain('Se acerca tu cumpleaños (mañana)');
    expect(texto).toContain('válida solo ese día');
    const { servicio: s2 } = montar({ cumple: { dia: 12, mes: 12 }, telefono: '987654321' });
    expect(decodeURIComponent(((await s2.saludar('20', false, usuario, undefined, ahora)) as any).url)).toContain('el sáb 12 dic');
  });

  it('no deja saludar con más de 7 días de anticipación ni si ya pasó', async () => {
    for (const cumple of [{ dia: 13, mes: 12 }, { dia: 4, mes: 12 }]) {
      const { servicio } = montar({ cumple });
      await expect(servicio.saludar('20', false, usuario, undefined, ahora)).rejects.toMatchObject({ response: { codigo: 'NO_ES_CUMPLEANOS_HOY' } });
    }
  });

  it('valida que sea cliente y que el id sea numérico', async () => {
    const { servicio } = montar({ esCliente: false });
    await expect(servicio.saludar('20', false, usuario, undefined, ahora)).rejects.toBeInstanceOf(NotFoundException);
    await expect(servicio.saludar('abc', false, usuario, undefined, ahora)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('usa los textos guardados en parametro si existen', async () => {
    const { servicio } = montar({ telefono: '987654321', parametros: { cumple_saludo_texto: 'Hola {nombre}, feliz día' } });
    const r: any = await servicio.saludar('20', false, usuario, undefined, ahora);
    expect(decodeURIComponent(r.url)).toContain('Hola Rosa, feliz día');
    expect(SALUDO_CORTESIA_POR_DEFECTO).toContain('bebida');
  });

  it('guardar textos exige {nombre} y máximo 600 caracteres', async () => {
    const { servicio, prisma } = montar({});
    await expect(servicio.guardarTextos({ saludo: 'Hola', saludoCortesia: 'Hola {nombre}' })).rejects.toMatchObject({ response: { codigo: 'FALTA_NOMBRE' } });
    await expect(servicio.guardarTextos({ saludo: 'Hola {nombre} ' + 'x'.repeat(600), saludoCortesia: 'Hola {nombre}' })).rejects.toMatchObject({
      response: { codigo: 'TEXTO_MUY_LARGO' },
    });
    expect(prisma.parametro.upsert).not.toHaveBeenCalled();
    await servicio.guardarTextos({ saludo: 'Hola {nombre}', saludoCortesia: 'Hola {nombre}, cortesía' });
    expect(prisma.parametro.upsert).toHaveBeenCalledTimes(4);
  });
});

describe('Lista de cumpleaños de clientes: chat por party_id con número oculto', () => {
  it('une el chat USUARIO_WA por party_id: ventana abierta y conversacionId, sin celular', async () => {
    const prisma: any = {
      userAccount: { findUnique: jest.fn(async () => ({ id: 1n })) },
      rolPermiso: { findMany: jest.fn(async () => [{ permiso: { modulo: 'clientes', accion: 'ver' } }]) },
      userAccountPermiso: { findMany: jest.fn(async () => []) },
      partyRole: {
        findMany: jest.fn(async () => [
          { party: { id: 20n, persona: { nombres: 'Rosa Elena', apellidos: 'Lima', cumple_dia: 5, cumple_mes: 12 }, cuentaCliente: null } },
        ]),
      },
      conversacion: { findMany: jest.fn(async () => [{ id: 77n, telefono: 'wa-user:abc123', party_id: 20n }]) },
      whatsappMensaje: { findMany: jest.fn(async () => [{ conversacion_id: 77n }]) },
    };
    const cortesias: any = { cortesiaCumpleanosPrevia: jest.fn(async () => '2026-12-01') };
    const svc = new EscritorioOperativoService(prisma, cortesias);
    const r = await svc.cumpleanosClientes({ partyId: 1n, rol: 'MOZO', roles: ['MOZO'] } as any, 31, ahora);
    expect(r.proximos[0]).toMatchObject({
      partyId: '20',
      conversacionId: '77',
      ventanaAbierta: true,
      celular: null,
      puedeSaludar: true,
      cortesiaEsteAnio: true,
    });
    expect(JSON.stringify(r)).not.toContain('wa-user');
  });
});

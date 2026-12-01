jest.mock('../acceso/acceso.guard', () => ({ AccesoGuard: class {} }));
jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CamaraRemotaDto, SalonVivoController } from './salon-vivo.controller';
import { SalonVivoCamaraService } from './salon-vivo-camara.service';
import { CLAVE_PERMISO } from '../acceso/permiso.decorator';

const redisFalso = () => {
  const datos = new Map<string, string>();
  const c: any = {
    status: 'ready',
    connect: jest.fn(),
    get: jest.fn(async (k: string) => datos.get(k) ?? null),
    set: jest.fn(async (k: string, v: string) => { datos.set(k, v); return 'OK'; }),
    del: jest.fn(async (k: string) => { datos.delete(k); return 1; }),
  };
  return { c, svc: new SalonVivoCamaraService({ obtenerCliente: () => c } as any) };
};

describe('cámara remota del salón en vivo', () => {
  it('guarda en Redis con vencimiento de 12 h, la lee y se suelta con null', async () => {
    const { c, svc } = redisFalso();
    await svc.fijar('cocina');
    expect(c.set).toHaveBeenCalledWith('salon-vivo:camara-remota', 'cocina', 'EX', 12 * 3600);
    expect(await svc.leer()).toBe('cocina');
    await svc.fijar(null);
    expect(await svc.leer()).toBeNull();
  });

  it('sin Redis usa memoria y expira a las 12 h', async () => {
    const svc = new SalonVivoCamaraService({ obtenerCliente: () => ({ status: 'end', connect: async () => { throw new Error('x'); } }) } as any);
    const ahora = Date.now();
    const spy = jest.spyOn(Date, 'now').mockReturnValue(ahora);
    await svc.fijar('capri');
    expect(await svc.leer()).toBe('capri');
    spy.mockReturnValue(ahora + 12 * 3600 * 1000 + 1);
    expect(await svc.leer()).toBeNull();
    spy.mockRestore();
  });

  it('un valor guardado que ya no es válido se ignora', async () => {
    const { c, svc } = redisFalso();
    await c.set('salon-vivo:camara-remota', 'otra');
    expect(await svc.leer()).toBeNull();
  });

  it('el DTO acepta las 4 vistas y null, y rechaza otra', async () => {
    for (const vista of ['general', 'cocina', 'salon', 'capri', null]) {
      expect(await validate(plainToInstance(CamaraRemotaDto, { vista }))).toHaveLength(0);
    }
    expect(await validate(plainToInstance(CamaraRemotaDto, { vista: 'techo' }))).toHaveLength(1);
  });

  it('el PUT pide el mismo permiso que la pantalla (salon_vivo/ver) y devuelve la vista fijada', async () => {
    const meta = Reflect.getMetadata(CLAVE_PERMISO, SalonVivoController.prototype.fijarCamara);
    expect(meta).toEqual({ modulo: 'salon_vivo', accion: 'ver' });
    const { svc } = redisFalso();
    const ctl = new SalonVivoController({} as any, svc);
    expect(await ctl.fijarCamara({ vista: 'salon' })).toEqual({ camaraRemota: 'salon' });
    expect(await ctl.fijarCamara({})).toEqual({ camaraRemota: null });
  });
});

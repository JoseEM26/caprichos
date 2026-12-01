jest.mock('../../comun/socket/eventos.gateway', () => ({ EventosGateway: class {} }));
import { TvEventosService, MAX_POR_LLAVE, LATIDO_MS } from './tv-eventos.service';

const gatewayFalso = () => {
  const fns = new Set<(e: string) => void>();
  return { fns, g: { escuchar: (f: any) => { fns.add(f); return () => fns.delete(f); } } as any, emitir: (e: string) => fns.forEach((f) => f(e)) };
};

describe('TvEventosService', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('avisa solo el tipo de los eventos del salón y no los ajenos; late cada 20 s', () => {
    const { g, emitir } = gatewayFalso();
    const rec: any[] = [];
    const sub = new TvEventosService(g).flujo('h')!.subscribe((x) => rec.push(x));
    emitir('pedido:estado'); emitir('mensajes:actualizado'); emitir('salon:mesa'); emitir('plano:cambio');
    jest.advanceTimersByTime(LATIDO_MS);
    expect(rec.map((r) => r.type + ':' + (r.data.tipo ?? ''))).toEqual(['listo:', 'cambio:pedido', 'cambio:salon', 'cambio:plano', 'latido:']);
    sub.unsubscribe();
  });

  it('limita las conexiones por llave y libera al cerrar', () => {
    const { g, fns } = gatewayFalso();
    const s = new TvEventosService(g);
    const subs = Array.from({ length: MAX_POR_LLAVE }, () => s.flujo('h')!.subscribe());
    expect(s.flujo('h')).toBeNull();
    expect(s.flujo('otra')).not.toBeNull();
    subs[0].unsubscribe();
    expect(s.flujo('h')).not.toBeNull();
    subs.forEach((x) => x.unsubscribe());
    expect(fns.size).toBeLessThanOrEqual(1);
  });
});

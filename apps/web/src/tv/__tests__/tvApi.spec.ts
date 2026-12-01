import { describe, it, expect, vi } from 'vitest';
import { escucharCambiosTv, leerBloquesSse } from '../tvApi';

describe('SSE de la TV', () => {
  it('lee bloques completos y deja el resto para el siguiente trozo', () => {
    const ev: string[] = [];
    let resto = leerBloquesSse('event: listo\ndata: {}\n\nevent: cam', (e) => ev.push(e));
    expect(resto).toBe('event: cam');
    resto = leerBloquesSse(resto + 'bio\ndata: {"tipo":"pedido"}\n\n', (e) => ev.push(e));
    expect(ev).toEqual(['listo', 'cambio']);
    expect(resto).toBe('');
  });

  it('manda la llave en la cabecera, avisa cambios y marca la caída al cortarse el stream', async () => {
    const trozo = new TextEncoder().encode('event: listo\ndata: {}\n\nevent: cambio\ndata: {"tipo":"salon"}\n\n');
    let i = 0;
    const fetchMock = vi.fn(async () => ({
      ok: true, status: 200,
      body: { getReader: () => ({ read: async () => (i++ === 0 ? { done: false, value: trozo } : { done: true, value: undefined }) }) },
    }));
    vi.stubGlobal('fetch', fetchMock);
    const alCambio = vi.fn(); const alEstado = vi.fn();
    const parar = escucharCambiosTv('/x', 'LLAVE', { alCambio, alEstado });
    await vi.waitFor(() => expect(alEstado).toHaveBeenCalledWith(false));
    parar();
    expect((fetchMock.mock.calls[0] as any)[1].headers.Authorization).toBe('Bearer LLAVE');
    expect(alEstado).toHaveBeenCalledWith(true);
    expect(alCambio).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});

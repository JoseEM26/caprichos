import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { salonEjemplo } from './datosEjemplo';

const h: { alCambio?: () => void; alEstado?: (a: boolean) => void } = {};
const tvFetch = vi.fn(async () => salonEjemplo());
vi.mock('../../../comun/socket', () => ({ useTiempoReal: vi.fn() }));
vi.mock('../../../tv/tvApi', () => ({
  tvFetch: (...a: unknown[]) => (tvFetch as any)(...a),
  llaveRevocada: () => false,
  escucharCambiosTv: (_r: string, _l: string, x: any) => { Object.assign(h, x); return () => undefined; },
}));
import { useSalonVivo } from '../useSalonVivo';

describe('useSalonVivo con llave de TV', () => {
  beforeEach(() => { vi.useFakeTimers(); tvFetch.mockClear(); });
  afterEach(() => vi.useRealTimers());

  const montar = async () => {
    const r = renderHook(() => useSalonVivo(8000, { llave: 'k' } as any));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    tvFetch.mockClear();
    return r;
  };

  it('un «cambio» pide el payload una sola vez tras 600 ms aunque lleguen varios seguidos', async () => {
    await montar();
    act(() => { h.alCambio!(); h.alCambio!(); h.alCambio!(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(599); });
    expect(tvFetch).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(2); });
    expect(tvFetch).toHaveBeenCalledTimes(1);
  });

  it('con el canal activo sondea cada 15 s y al caerse vuelve a 5 s', async () => {
    await montar();
    act(() => h.alEstado!(true));
    await act(async () => { await vi.advanceTimersByTimeAsync(14_000); });
    expect(tvFetch).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1_100); });
    expect(tvFetch).toHaveBeenCalledTimes(1);
    act(() => h.alEstado!(false));
    tvFetch.mockClear();
    await act(async () => { await vi.advanceTimersByTimeAsync(5_100); });
    expect(tvFetch).toHaveBeenCalledTimes(1);
  });

  it('sin canal (aún no conectó) sondea cada 5 s', async () => {
    await montar();
    await act(async () => { await vi.advanceTimersByTimeAsync(10_100); });
    expect(tvFetch).toHaveBeenCalledTimes(2);
  });
});

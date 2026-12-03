import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CambioPagoDePedido } from '../CambioCobroRepartidor';
import { cambioCobroApi } from '../cambioCobroApi';
import * as socketModulo from '../../../comun/socket';

const pedido = (extra: Record<string, unknown> = {}) => ({ id: '7', codigo: 'CP-7', estado: 'EN_CAMINO', total: 40, pago_metodo: 'EFECTIVO', entregado_en: null, ...extra }) as any;

describe('«Cambiar forma de pago» en la tarjeta de la lista del repartidor', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(socketModulo, 'useEventos').mockImplementation(() => {});
    vi.spyOn(cambioCobroApi, 'vigente').mockResolvedValue(null);
  });

  it('se ve en la tarjeta de un pedido asignado (LISTO) y en camino', async () => {
    for (const estado of ['LISTO', 'EN_CAMINO']) {
      const { unmount } = render(<CambioPagoDePedido pedido={pedido({ estado })} />);
      expect(await screen.findByTestId('btn-cambiar-pago')).toBeInTheDocument();
      unmount();
    }
  });

  it('con Culqi no hay botón', () => {
    render(<CambioPagoDePedido pedido={pedido({ pagado_en_linea: true })} />);
    expect(screen.queryByTestId('btn-cambiar-pago')).toBeNull();
    expect(screen.getByTestId('aviso-pago-en-linea')).toBeInTheDocument();
  });

  it('al cambiar, la lista se recarga automáticamente (alCambiado)', async () => {
    vi.spyOn(cambioCobroApi, 'solicitar').mockResolvedValue({ id: '1', pedidoId: '7', estado: 'APROBADA', planOriginal: [], planSolicitado: [], pagaCon: null, voucherIds: [], motivo: null, solicitadoPor: null, solicitadoEn: '', resueltoPor: null, resueltoEn: null });
    const alCambiado = vi.fn();
    render(<CambioPagoDePedido pedido={pedido()} alCambiado={alCambiado} />);
    fireEvent.click(await screen.findByTestId('btn-cambiar-pago'));
    fireEvent.click(screen.getByTestId('enviar-cambio-pago'));
    await waitFor(() => expect(alCambiado).toHaveBeenCalledTimes(1));
  });
});

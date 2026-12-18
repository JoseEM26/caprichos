import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { ModalCapturasPedido } from '../componentes/ModalCapturasPedido';
import { vouchersApi } from '../../vouchers/vouchersApi';

// El componente real pide las capturas al servidor: el mock solo informa qué medios siguen sin foto
let faltanMock: string[] = [];
vi.mock('../../pedidos/CapturasPlanDigital', () => ({
  CapturasPlanDigital: ({ alCambiar }: { alCambiar: (faltan: string[]) => void }) => {
    useEffect(() => alCambiar(faltanMock), [alCambiar]);
    return <div data-testid="capturas-mock" />;
  },
}));

describe('ModalCapturasPedido - captura opcional sin casilla', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(vouchersApi, 'guardarPlanPago').mockResolvedValue({ ok: true } as any);
  });

  const pedido = { id: 'P-20', codigo: 'C-20' };
  const planYape = [{ medio: 'YAPE', monto: 32 }] as any;

  it('sin captura se puede registrar el pago sin casilla y viaja registrarPago(true)', async () => {
    faltanMock = ['YAPE'];
    const registrar = vi.fn().mockResolvedValue(undefined);
    render(<ModalCapturasPedido pedido={pedido} plan={planYape} registrarPago={registrar} alTerminar={vi.fn()} />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Registrar pago' })).not.toBeDisabled());
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Registrar pago' }));
    await waitFor(() => expect(registrar).toHaveBeenCalledWith(true));
  });

  it('con todas las capturas el pago viaja registrarPago(false)', async () => {
    faltanMock = [];
    const registrar = vi.fn().mockResolvedValue(undefined);
    render(<ModalCapturasPedido pedido={pedido} plan={planYape} registrarPago={registrar} alTerminar={vi.fn()} />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Registrar pago' })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: 'Registrar pago' }));
    await waitFor(() => expect(registrar).toHaveBeenCalledWith(false));
  });
});

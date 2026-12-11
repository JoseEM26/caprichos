import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModalCobrar } from '../ModalCobrar';
import { Pedido } from '../pedidosApi';
import { vouchersApi } from '../../vouchers/vouchersApi';
import { api, ErrorApi } from '../../../comun/api';

const base: Pedido = {
  id: '90', codigo: 'CP-090', canal: 'MOZO', modalidad: 'MESA', estado: 'COLA', pago_estado: 'PENDIENTE',
  total: '40.00', subtotal: '40.00', descuento: '0', creado_en: '2026-11-13T18:00:00Z', pago_metodo: 'EFECTIVO',
};

describe('ModalCobrar: doble clic y YA_COBRADO', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(vouchersApi, 'listarVouchers').mockResolvedValue([] as any);
    vi.spyOn(api, 'get').mockResolvedValue({ propina: { caja: false, tope: 50 } } as any);
  });

  it('dos clics en Cobrar mandan un solo cobro', async () => {
    const cobrar = vi.fn().mockResolvedValue({});
    render(<ModalCobrar pedido={base} alCerrar={vi.fn()} alCobrarExitoso={vi.fn()} cobrar={cobrar} />);
    fireEvent.click(await screen.findByRole('button', { name: /Registrar cobro/ }));
    const ok = await screen.findByRole('button', { name: 'Cobrar' });
    fireEvent.click(ok);
    fireEvent.click(ok);
    await waitFor(() => expect(cobrar).toHaveBeenCalled());
    expect(cobrar).toHaveBeenCalledTimes(1);
  });

  it('YA_COBRADO se trata como éxito: avisa y refresca, sin error', async () => {
    const alerta = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    const cobrar = vi.fn().mockRejectedValue(new ErrorApi('YA_COBRADO', 'El pedido ya fue cobrado', 409));
    const exito = vi.fn();
    render(<ModalCobrar pedido={base} alCerrar={vi.fn()} alCobrarExitoso={exito} cobrar={cobrar} />);
    fireEvent.click(await screen.findByRole('button', { name: /Registrar cobro/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cobrar' }));
    await waitFor(() => expect(exito).toHaveBeenCalledTimes(1));
    expect(alerta).toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModalCompraRapida } from '../ModalCompraRapida';
import { comprasApi } from '../comprasApi';

describe('ModalCompraRapida: sin doble envio', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(comprasApi, 'listarInsumos').mockResolvedValue([
      { id: '1', nombre: 'Leche', unidad_almacen: 'LT' },
    ]);
  });

  it('mientras guarda, el boton de confirmar queda bloqueado y solo se envia una vez', async () => {
    const espera = vi.spyOn(comprasApi, 'registrarCompraRapida').mockReturnValue(new Promise(() => {}) as any);
    render(<ModalCompraRapida abierto alCerrar={vi.fn()} alGuardar={vi.fn()} />);
    await waitFor(() => expect(screen.getByPlaceholderText('Ej. 5')).toBeInTheDocument());
    fireEvent.change(screen.getByPlaceholderText('Ej. 5'), { target: { value: '2' } });
    fireEvent.change(screen.getByPlaceholderText('Ej. 25.00'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar compra' }));
    const si = await screen.findByRole('button', { name: /Sí, registrar/ });
    fireEvent.click(si);
    fireEvent.click(si);
    expect(espera).toHaveBeenCalledTimes(1);
    expect(si).toBeDisabled();
  });
});

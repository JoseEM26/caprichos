import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModalRegistrarCompra } from '../ModalRegistrarCompra';
import { comprasApi } from '../comprasApi';

const prov: any = { id: '1', razonSocial: 'P', nombreComercial: 'P', activo: true };
const ins: any = {
  id: '9', nombre: 'Azucar', unidadAlmacen: 'KG', unidadCompra: 'BOLSA',
  factorConversion: 1, costoUnitario: 0,
};

describe('ModalRegistrarCompra', () => {
  beforeEach(() => vi.restoreAllMocks());

  const llenar = async (costo: string) => {
    render(<ModalRegistrarCompra abierto alCerrar={vi.fn()} alGuardar={vi.fn()} proveedores={[prov]} insumos={[ins]} />);
    fireEvent.change(screen.getByPlaceholderText(/F001/i), { target: { value: 'F001-1' } });
    fireEvent.change(screen.getByPlaceholderText(/buscar insumo/i), { target: { value: 'Azu' } });
    fireEvent.click(await screen.findByText('Azucar'));
    const spin = screen.getAllByRole('spinbutton');
    fireEvent.change(spin[spin.length - 1], { target: { value: costo } });
  };

  it('rechaza costo 0 con mensaje claro y no llama a la API', async () => {
    const reg = vi.spyOn(comprasApi, 'registrarCompra').mockResolvedValue({} as any);
    await llenar('0');
    fireEvent.click(screen.getByRole('button', { name: /registrar compra/i, hidden: false }));
    expect(await screen.findByText(/costo unitario debe ser mayor a 0/i)).toBeInTheDocument();
    expect(reg).not.toHaveBeenCalled();
  });

  it('envia fechaCompra y sin montoTotal/igv/fechaEmision', async () => {
    const reg = vi.spyOn(comprasApi, 'registrarCompra').mockResolvedValue({} as any);
    await llenar('5');
    fireEvent.click(screen.getByRole('button', { name: /registrar compra/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Sí, registrar/ }));
    await waitFor(() => expect(reg).toHaveBeenCalled());
    const dto: any = reg.mock.calls[0][0];
    expect(dto.fechaCompra).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dto).not.toHaveProperty('montoTotal');
    expect(dto).not.toHaveProperty('igv');
    expect(dto).not.toHaveProperty('fechaEmision');
  });
});

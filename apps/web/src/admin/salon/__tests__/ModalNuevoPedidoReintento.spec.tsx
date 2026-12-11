import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { continuarYEnviar, irAlPago } from './continuarYEnviar';
import { ModalNuevoPedidoMesa } from '../componentes/ModalNuevoPedidoMesa';
import { salonApi } from '../api';
import { api } from '../../../comun/api';
import { pedidosApi } from '../../pedidos/pedidosApi';
import { llenarPagaCon } from './ayudaPagaCon';

vi.mock('../api', () => ({
  salonApi: { obtenerCarta: vi.fn(), obtenerPlano: vi.fn(), abrirPedidoMesa: vi.fn() },
}));
vi.mock('../../pedidos/pedidosApi', () => ({ pedidosApi: { crearPedidoAdmin: vi.fn() } }));
vi.mock('../../vouchers/vouchersApi', () => ({ vouchersApi: { subirVoucher: vi.fn() } }));
vi.mock('../../../comun/api', async (orig) => ({
  ...(await orig<typeof import('../../../comun/api')>()),
  api: { post: vi.fn(), get: vi.fn() },
}));

const carta = {
  categorias: [
    { id: 'cat-1', nombre: 'Bebidas', orden: 1, productos: [{ id: 'prod-1', nombre: 'Café Americano', descripcion: '', fotoUrl: null, precio: 20, tamanos: [], grupos: [], activo: true, disponible: true }] },
  ],
};

const elegirBoleta = () => {
  const b = screen.queryByTestId('comprobante-BOLETA');
  if (b && b.getAttribute('aria-pressed') !== 'true') fireEvent.click(b);
};

async function llegarAlPago() {
  render(<ModalNuevoPedidoMesa abierto={true} alCerrar={vi.fn()} pisos={[]} pasoInicial="modal" />);
  fireEvent.click(screen.getByRole('button', { name: /Para llevar/ }));
  fireEvent.change(screen.getByPlaceholderText('Ej.: María López'), { target: { value: 'Ana' } });
  fireEvent.change(screen.getByPlaceholderText('9 dígitos'), { target: { value: '987654321' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continuar a productos →' }));
  fireEvent.click(await screen.findByText('Café Americano'));
  fireEvent.change(await screen.findByPlaceholderText('Ej.: Lucía o Mesa 4'), { target: { value: 'Ana' } });
  fireEvent.click(screen.getByText('Agregar al pedido'));
  irAlPago();
}

describe('ModalNuevoPedidoMesa: reintento y descuentos en vuelo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(salonApi.obtenerCarta).mockResolvedValue(carta as any);
    vi.mocked(salonApi.obtenerPlano).mockResolvedValue([] as any);
    vi.mocked(api.get).mockResolvedValue({ medios: ['EFECTIVO'] } as any);
    vi.mocked(api.post).mockResolvedValue({ descuentoTotal: 0 });
  });

  it('5. un reintento del mismo pedido reutiliza la clave de idempotencia', async () => {
    vi.mocked(pedidosApi.crearPedidoAdmin).mockRejectedValueOnce(new Error('sin red')).mockResolvedValue({ id: 'p1', codigo: 'CP-1' } as any);
    await llegarAlPago();
    await waitFor(() => expect(screen.queryByText(/Calculando descuentos/)).not.toBeInTheDocument());
    elegirBoleta();
    llenarPagaCon();
    await continuarYEnviar();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, registrar' }));
    await waitFor(() => expect(pedidosApi.crearPedidoAdmin).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Sí, registrar' })).not.toBeInTheDocument());
    await continuarYEnviar();
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, registrar' }));
    await waitFor(() => expect(pedidosApi.crearPedidoAdmin).toHaveBeenCalledTimes(2));
    const claves = vi.mocked(pedidosApi.crearPedidoAdmin).mock.calls.map((c) => c[1]);
    expect(claves[0]).toBeTruthy();
    expect(claves[1]).toBe(claves[0]);
  });

  it('6. mientras la vista previa está en vuelo el total dice «Calculando descuentos…» y no deja enviar', async () => {
    let soltar: (v: unknown) => void = () => {};
    vi.mocked(api.post).mockReturnValue(new Promise((r) => { soltar = r; }) as any);
    await llegarAlPago();
    expect((await screen.findAllByText(/Calculando descuentos/)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Enviar a cocina/ })).toBeDisabled();
    soltar({ descuentoTotal: 5 });
    await waitFor(() => expect(screen.queryByText(/Calculando descuentos/)).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Enviar a cocina · S\/ 15\.00/ })).toBeInTheDocument();
  });
});

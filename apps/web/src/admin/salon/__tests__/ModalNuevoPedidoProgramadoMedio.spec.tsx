import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { irAlPago } from './continuarYEnviar';
import { ModalNuevoPedidoMesa } from '../componentes/ModalNuevoPedidoMesa';
import { salonApi } from '../api';
import { api } from '../../../comun/api';
import { pedidosApi } from '../../pedidos/pedidosApi';

vi.mock('../api', () => ({
  salonApi: { obtenerCarta: vi.fn(), obtenerPlano: vi.fn(), abrirPedidoMesa: vi.fn() },
}));
vi.mock('../../pedidos/pedidosApi', () => ({
  pedidosApi: { crearPedidoAdmin: vi.fn() },
}));

const cartaMock = {
  categorias: [
    {
      id: 'cat-1',
      nombre: 'Bebidas',
      orden: 1,
      productos: [
        {
          id: 'prod-1',
          nombre: 'Café Americano',
          descripcion: 'Café tostado',
          fotoUrl: null,
          precio: 8.5,
          tamanos: [],
          grupos: [],
          sabores: [],
          noSumaBeneficios: false,
          disponible: true,
          agotadoHasta: null,
        },
      ],
    },
  ],
};

/** Llega al paso «Pago» de un pedido para llevar de un café, con cliente y celular. */
async function llegarAlPagoLlevar() {
  render(<ModalNuevoPedidoMesa abierto={true} alCerrar={vi.fn()} pisos={[]} pasoInicial="modal" alExitoPedido={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: /Para llevar/ }));
  fireEvent.change(screen.getByPlaceholderText('Ej.: María López'), { target: { value: 'Ana' } });
  fireEvent.change(screen.getByPlaceholderText('9 dígitos'), { target: { value: '987654321' } });
  fireEvent.click(screen.getByRole('button', { name: 'Continuar a productos →' }));
  fireEvent.click(await screen.findByText('Café Americano'));
  // Las bebidas piden el nombre de quien la toma (va en la etiqueta del vaso)
  fireEvent.change(await screen.findByPlaceholderText('Ej.: Lucía o Mesa 4'), { target: { value: 'Ana' } });
  fireEvent.click(screen.getByText('Agregar al pedido'));
  irAlPago();
}

/** Elige «Mañana» con hora, y pulsa Programar. */
async function programarManana() {
  fireEvent.click(await screen.findByRole('radio', { name: 'Mañana' }));
  fireEvent.change(screen.getByLabelText('Hora del pedido'), { target: { value: '08:30' } });
  await waitFor(() => expect(screen.queryByText(/Calculando descuentos/)).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: /^Programar pedido/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Sí, registrar' }));
}

describe('ModalNuevoPedidoMesa: pedido programado conserva el medio de pago elegido', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(api, 'get').mockResolvedValue({ medios: ['EFECTIVO', 'YAPE', 'PLIN', 'TARJETA', 'TRANSFERENCIA'] } as any);
    vi.mocked(salonApi.obtenerCarta).mockResolvedValue(cartaMock as any);
    vi.mocked(salonApi.obtenerPlano).mockResolvedValue([] as any);
    vi.mocked(pedidosApi.crearPedidoAdmin).mockResolvedValue({ id: 'ped-1', codigo: 'CP-W001', estado: 'PROGRAMADO', total: 8.5 } as any);
  });

  it('programado con Yape envía el medio YAPE (no EFECTIVO fijo) y no pide cobro', async () => {
    await llegarAlPagoLlevar();
    const grupo = await screen.findByRole('group', { name: '¿Cómo paga?' });
    fireEvent.click(within(grupo).getByRole('button', { name: 'Yape' }));
    await programarManana();

    await waitFor(() => expect(pedidosApi.crearPedidoAdmin).toHaveBeenCalledTimes(1));
    const payload = vi.mocked(pedidosApi.crearPedidoAdmin).mock.calls[0][0] as any;
    expect(payload.programadoPara).toBeTruthy();
    expect(payload.pago.metodo).toBe('YAPE');
    expect(payload.pago.pagaCon).toBeUndefined();
  });

  it('programado en efectivo sigue enviando EFECTIVO sin «con cuánto paga»', async () => {
    await llegarAlPagoLlevar();
    await programarManana();

    await waitFor(() => expect(pedidosApi.crearPedidoAdmin).toHaveBeenCalledTimes(1));
    const payload = vi.mocked(pedidosApi.crearPedidoAdmin).mock.calls[0][0] as any;
    expect(payload.pago.metodo).toBe('EFECTIVO');
    expect(payload.pago.pagaCon).toBeUndefined();
  });
});

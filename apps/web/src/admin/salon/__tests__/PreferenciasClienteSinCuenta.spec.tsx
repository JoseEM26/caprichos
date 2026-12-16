import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ModalNuevoPedidoMesa } from '../componentes/ModalNuevoPedidoMesa';
import { salonApi } from '../api';
import { api } from '../../../comun/api';

vi.mock('../useSalonSocket', () => ({
  useSalonSocket: () => ({ avisoListo: null, cerrarAvisoListo: () => {} }),
}));
vi.mock('../api', () => ({
  salonApi: { obtenerCarta: vi.fn(), obtenerPlano: vi.fn(), abrirPedidoMesa: vi.fn() },
}));
vi.mock('../../pedidos/pedidosApi', () => ({
  pedidosApi: { crearPedidoAdmin: vi.fn() },
}));
vi.mock('../../../comun/api', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));
vi.mock('../../creditos/creditosApi', () => ({
  listarPersonalActivo: vi.fn(async () => []),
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

const invitado = {
  encontrado: true,
  conCuenta: false,
  party: '88',
  nombre: 'Luis Rojas',
  telefono: '987654321',
  puntos: 7,
  direcciones: [],
  facturacion: null,
  recurrentes: [],
};

let respuestaCuenta: any = invitado;
let respuestaPreferencias: any = { masPedidos: [], ultimosPedidos: [], ultimaCompra: null };

/** Abre el alta, elige modalidad y deja el paso de datos del cliente listo */
function abrirPaso(modalidad: 'Para llevar' | 'Delivery') {
  render(
    <ModalNuevoPedidoMesa abierto={true} alCerrar={vi.fn()} pisos={[]} pasoInicial="modal" />,
  );
  fireEvent.click(screen.getByRole('button', { name: new RegExp(modalidad) }));
}

/** Escribe el celular y espera la respuesta de la consulta */
async function escribirCelular(cel: string) {
  fireEvent.change(screen.getByLabelText(/Celular del cliente/), { target: { value: cel } });
}



describe('Caja/Mozo: cliente sin cuenta y botón Preferencias', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(salonApi.obtenerCarta).mockResolvedValue(cartaMock as any);
    vi.mocked(salonApi.obtenerPlano).mockResolvedValue([] as any);
    vi.mocked(api.get).mockImplementation(async (ruta: string) => {
      if (ruta.startsWith('/admin/clientes/por-telefono/')) return respuestaCuenta;
      if (ruta.startsWith('/admin/clientes/preferencias/')) return respuestaPreferencias;
      return { items: [] };
    });
  });

  it('invitado: autocompleta el nombre, muestra sus puntos y avisa que no puede canjear', async () => {
    respuestaCuenta = invitado;
    abrirPaso('Para llevar');
    await escribirCelular('987654321');
    expect(await screen.findByText(/Cliente sin cuenta: Luis Rojas/)).toBeInTheDocument();
    expect(screen.getByTestId('puntos-cliente')).toHaveTextContent('7.00 puntos');
    expect(screen.getByText(/aún no puede canjearlos: necesita cuenta/)).toBeInTheDocument();
    expect(document.getElementById('cli-nombre')).toHaveValue('Luis Rojas');
    expect(screen.queryByText(/Celular sin cuenta/)).toBeNull();
  });

  it('Preferencias va plegado y no pide nada hasta pulsarlo; al abrir muestra más pedidos y últimos pedidos', async () => {
    respuestaCuenta = invitado;
    respuestaPreferencias = {
      masPedidos: [{ productoId: 'prod-1', nombre: 'Café Americano', veces: 4 }],
      ultimosPedidos: [{ id: '9', fecha: '2026-12-10T15:00:00.000Z', total: 17, resumen: '2 × Café Americano' }],
      ultimaCompra: '2026-12-10T15:00:00.000Z',
    };
    abrirPaso('Para llevar');
    await escribirCelular('987654321');
    const boton = await screen.findByRole('button', { name: /Preferencias/ });
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('panel-preferencias')).toBeNull();
    expect(vi.mocked(api.get).mock.calls.some(([r]) => String(r).includes('/preferencias/'))).toBe(false);

    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    expect(await screen.findByText(/Última compra:/)).toBeInTheDocument();
    expect(screen.getByText(/2 × Café Americano/)).toBeInTheDocument();
    expect(vi.mocked(api.get)).toHaveBeenCalledWith('/admin/clientes/preferencias/88');

    fireEvent.click(screen.getByRole('button', { name: /Agregar Café Americano, lo ha pedido 4 veces/ }));
    expect(await screen.findByText('Agregar al pedido')).toBeInTheDocument();

    fireEvent.click(boton);
    expect(screen.queryByTestId('panel-preferencias')).toBeNull();
  });

  it('sin historial: «Aún no tiene compras»', async () => {
    respuestaCuenta = invitado;
    respuestaPreferencias = { masPedidos: [], ultimosPedidos: [], ultimaCompra: null };
    abrirPaso('Para llevar');
    await escribirCelular('987654321');
    fireEvent.click(await screen.findByRole('button', { name: /Preferencias/ }));
    expect(await screen.findByText('Aún no tiene compras.')).toBeInTheDocument();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModalNuevoPedidoMesa } from '../componentes/ModalNuevoPedidoMesa';
import { salonApi } from '../api';
import { pedidosApi } from '../../pedidos/pedidosApi';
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

const pedidoCreado = { id: 'ped-9', codigo: 'CP-W009', estado: 'COLA', total: 8.5 };

const cuentaAna = {
  encontrado: true,
  party: '100',
  nombre: 'Ana Pérez',
  telefono: '987654321',
  puntos: 12.5,
  direcciones: [
    {
      id: '7',
      direccion: 'Av. Las Palmeras 123',
      referencia: 'Portón azul',
      lat: -12.046374,
      lng: -77.042793,
      alias: null,
      usos: 3,
      ultimoUsoEn: '2026-10-20T15:04:00.000Z',
      origen: 'CARTA',
    },
    {
      id: '8',
      direccion: 'Jr. Lima 500',
      referencia: null,
      lat: null,
      lng: null,
      alias: null,
      usos: 1,
      ultimoUsoEn: '2026-09-02T10:00:00.000Z',
      origen: 'MOZO',
    },
  ],
};

/** Respuesta de GET /admin/clientes/por-telefono/:telefono que devolverá el mock en cada prueba */
let respuestaCuenta: any = { encontrado: false };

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


describe('Caja: compras recurrentes del cliente', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(salonApi.obtenerCarta).mockResolvedValue(cartaMock as any);
    vi.mocked(salonApi.obtenerPlano).mockResolvedValue([] as any);
    vi.mocked(api.get).mockImplementation(async (ruta: string) => {
      if (ruta.startsWith('/admin/clientes/por-telefono/')) return respuestaCuenta;
      return { items: [] };
    });
  });

  it('muestra «Suele pedir» con los productos de la carta y abre su ventana de opciones con un clic', async () => {
    respuestaCuenta = {
      ...cuentaAna,
      recurrentes: [
        { productoId: 'prod-1', nombre: 'Café Americano', veces: 5 },
        { productoId: 'ya-no-esta', nombre: 'Producto retirado', veces: 3 },
      ],
    };
    abrirPaso('Para llevar');
    await escribirCelular('987654321');
    const chip = await screen.findByRole('button', { name: /Agregar Café Americano, lo ha pedido 5 veces/ });
    expect(screen.queryByText(/Producto retirado/)).toBeNull();
    fireEvent.click(chip);
    expect(await screen.findByText('Agregar al pedido')).toBeInTheDocument();
  });

  it('sin historial no muestra nada', async () => {
    respuestaCuenta = { ...cuentaAna, recurrentes: [] };
    abrirPaso('Para llevar');
    await escribirCelular('987654321');
    await screen.findByText('Cliente registrado: Ana Pérez');
    expect(screen.queryByTestId('compras-recurrentes')).toBeNull();
  });
});

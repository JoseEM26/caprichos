import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { sinDescuentosPendientes } from './continuarYEnviar';
import { ModalNuevoPedidoMesa } from '../componentes/ModalNuevoPedidoMesa';
import { salonApi } from '../api';
import { api } from '../../../comun/api';
import { listarPersonalActivo } from '../../creditos/creditosApi';

/** Elige boleta en el selector obligatorio (si el paso lo muestra y aún no hay elección). */
const elegirBoleta = () => {
  const b = screen.queryByTestId('comprobante-BOLETA');
  if (b && b.getAttribute('aria-pressed') !== 'true') fireEvent.click(b);
};

vi.mock('../useSalonSocket', () => ({
  useSalonSocket: () => ({ avisoListo: null, cerrarAvisoListo: () => {} }),
}));
vi.mock('../api', () => ({
  salonApi: { obtenerCarta: vi.fn(), obtenerPlano: vi.fn(), abrirPedidoMesa: vi.fn() },
}));
vi.mock('../../../comun/api', () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));
vi.mock('../../creditos/creditosApi', () => ({
  listarPersonalActivo: vi.fn(),
}));

const cartaConCafe = {
  categorias: [
    {
      id: 'cat-1',
      nombre: 'Bebidas',
      orden: 1,
      productos: [
        { id: 'prod-1', nombre: 'Café Americano', descripcion: 'Café tostado', fotoUrl: null, precio: 8.5, tamanos: [], grupos: [], sabores: [], noSumaBeneficios: false, disponible: true, agotadoHasta: null },
      ],
    },
  ],
};
const pisoConMesa = [
  {
    id: '1',
    nombre: 'Piso 1',
    activo: true,
    mesas: [
      { id: 'm1', pisoId: '1', tipo: 'MESA', numero: 1, nombre: 'Mesa 1', asientos: 4, x: 2, y: 5, ancho: 2, alto: 2, activo: true, estado: 'LIBRE' as const },
    ],
  },
];

let respuestaCuenta: any = { encontrado: false };

async function agregarCafe() {
  fireEvent.click(await screen.findByText('Café Americano'));
  fireEvent.change(await screen.findByPlaceholderText('Ej.: Lucía o Mesa 4'), { target: { value: 'Mario' } });
  fireEvent.click(screen.getByText('Agregar al pedido'));
}

async function enviarComanda() {
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  elegirBoleta();
  await sinDescuentosPendientes();
  fireEvent.click(screen.getByRole('button', { name: /^Enviar a cocina/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Sí, enviar comanda' }));
}

describe('Pedido de mesa: el celular identifica al cliente', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    respuestaCuenta = { encontrado: false };
    vi.mocked(salonApi.obtenerCarta).mockResolvedValue(cartaConCafe as any);
    vi.mocked(salonApi.obtenerPlano).mockResolvedValue([] as any);
    vi.mocked(salonApi.abrirPedidoMesa).mockResolvedValue({ id: 'ped-1' } as any);
    vi.mocked(listarPersonalActivo).mockResolvedValue([]);
    vi.mocked(api.get).mockImplementation(async (ruta: string) =>
      ruta.startsWith('/admin/clientes/por-telefono/') ? respuestaCuenta : ({ items: [] } as any),
    );
    vi.mocked(api.post).mockImplementation(async (ruta: string) =>
      ruta === '/admin/ofertas/vista-previa'
        ? ({ descuentoTotal: 0, montoCanjeable: 20, puntosEstimados: 0 } as any)
        : ({} as any),
    );
  });

  it('con cuenta: autocompleta nombre y puntos, muestra canje y envía clientePartyId; sin bloque ¿Quién pide?', async () => {
    respuestaCuenta = { encontrado: true, conCuenta: true, party: '100', nombre: 'Ana Pérez', telefono: '987654321', puntos: 12, direcciones: [], facturacion: null, recurrentes: [] };
    render(<ModalNuevoPedidoMesa abierto={true} alCerrar={vi.fn()} pisos={pisoConMesa} pasoInicial="modal" mesasPreseleccionadasIds={['m1']} />);
    await agregarCafe();

    fireEvent.change(screen.getByLabelText('Celular del cliente (opcional)'), { target: { value: '987654321' } });
    expect(await screen.findByText('Cliente registrado: Ana Pérez')).toBeInTheDocument();
    expect(screen.getByTestId('puntos-cliente')).toHaveTextContent('12.00 puntos');
    expect((screen.getByLabelText('Nombre del cliente *') as HTMLInputElement).value).toBe('Ana Pérez');
    expect(screen.getByTestId('canje-puntos-local')).toBeInTheDocument();

    // El bloque «¿Quién pide?» y el buscador de clientes por nombre ya no existen
    expect(screen.queryByText('¿QUIÉN PIDE?')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cliente con cuenta (celular)' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cliente nuevo' })).toBeNull();
    expect(vi.mocked(api.get).mock.calls.some(([r]) => String(r).startsWith('/admin/clientes?'))).toBe(false);

    await enviarComanda();
    await waitFor(() => expect(salonApi.abrirPedidoMesa).toHaveBeenCalledTimes(1));
    const [payload] = vi.mocked(salonApi.abrirPedidoMesa).mock.calls[0];
    expect(payload.clientePartyId).toBe('100');
    expect(payload.cliente).toEqual({ nombre: 'Ana Pérez', telefono: '987654321' });
  });

  it('invitado de solo pedido (party null): autocompleta nombre, no muestra Preferencias ni canje y no envía clientePartyId', async () => {
    respuestaCuenta = { encontrado: true, conCuenta: false, party: null, nombre: 'Luis Rojas', telefono: '987654321', puntos: 0, direcciones: [], facturacion: null, recurrentes: [] };
    render(<ModalNuevoPedidoMesa abierto={true} alCerrar={vi.fn()} pisos={pisoConMesa} pasoInicial="modal" mesasPreseleccionadasIds={['m1']} />);
    await agregarCafe();

    fireEvent.change(screen.getByLabelText('Celular del cliente (opcional)'), { target: { value: '987654321' } });
    expect(await screen.findByText(/Cliente sin cuenta: Luis Rojas/)).toBeInTheDocument();
    expect(screen.getByTestId('puntos-cliente')).toHaveTextContent('Sin puntos');
    expect((screen.getByLabelText('Nombre del cliente *') as HTMLInputElement).value).toBe('Luis Rojas');
    expect(screen.queryByText(/Cliente registrado/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Preferencias/ })).toBeNull();
    expect(screen.getByRole('note')).toHaveTextContent(/invitado/);

    await enviarComanda();
    await waitFor(() => expect(salonApi.abrirPedidoMesa).toHaveBeenCalledTimes(1));
    const [payload] = vi.mocked(salonApi.abrirPedidoMesa).mock.calls[0];
    expect(payload.clientePartyId).toBeUndefined();
    expect(payload.cliente).toEqual({ nombre: 'Luis Rojas', telefono: '987654321' });
  });
});

describe('Pedido del personal: se elige desde el inicio y se puede cambiar de trabajador', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(salonApi.obtenerCarta).mockResolvedValue(cartaConCafe as any);
    vi.mocked(salonApi.obtenerPlano).mockResolvedValue([] as any);
    vi.mocked(salonApi.abrirPedidoMesa).mockResolvedValue({ id: 'ped-1' } as any);
    vi.mocked(api.get).mockResolvedValue({ items: [] } as any);
    vi.mocked(api.post).mockResolvedValue({ descuentoTotal: 0, descuentoPersonal: { pct: 25, monto: 2.13 } } as any);
    vi.mocked(listarPersonalActivo).mockResolvedValue([
      { partyId: '2', nombre: 'María Soto', rol: 'MOZO', descuentoPct: 25 },
      { partyId: '3', nombre: 'Luis Peña', rol: 'MOZO', descuentoPct: 40 },
    ]);
  });

  it('«Cambiar» vuelve a la lista de trabajadores y regresa al carrito sin perder productos ni preguntar modalidad', async () => {
    render(<ModalNuevoPedidoMesa abierto={true} alCerrar={vi.fn()} pisos={[]} pasoInicial="modal" />);
    fireEvent.click(screen.getByRole('button', { name: /Pedido del personal/ }));
    fireEvent.click(await screen.findByRole('button', { name: /María Soto/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Para llevar \(sin mesa\)/ }));
    await agregarCafe();

    expect(screen.getByText(/María Soto \(con descuento\)/)).toBeInTheDocument();
    expect(screen.getByText(/1 x Café Americano/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cambiar' }));
    expect(await screen.findByRole('button', { name: /Luis Peña/ })).toBeInTheDocument();
    expect(screen.queryByText(/¿Dónde lo va a consumir/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Luis Peña/ }));
    expect(await screen.findByText(/Luis Peña \(con descuento\)/)).toBeInTheDocument();
    expect(screen.getByText(/1 x Café Americano/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /En el local \(elegir mesa\)/ })).toBeNull();
  });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { continuarYEnviar, irAlPago } from './continuarYEnviar';
import { ModalNuevoPedidoMesa } from '../componentes/ModalNuevoPedidoMesa';
import { salonApi } from '../api';
import { pedidosApi } from '../../pedidos/pedidosApi';
import { api } from '../../../comun/api';
import { llenarPagaCon } from './ayudaPagaCon';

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

/** Lleva el pedido desde los datos del cliente hasta registrarlo (un café) */
async function registrarCafe() {
  fireEvent.click(screen.getByRole('button', { name: 'Continuar a productos →' }));
  fireEvent.click(await screen.findByText('Café Americano'));
  fireEvent.change(await screen.findByPlaceholderText('Ej.: Lucía o Mesa 4'), {
    target: { value: 'Ana' },
  });
  fireEvent.click(screen.getByText('Agregar al pedido'));
  irAlPago();
  // En delivery con efectivo «con cuánto paga» es obligatorio (el repartidor sale con el vuelto)
  const pagaCon = await screen.findByPlaceholderText(/Mínimo S\/|Obligatorio/).catch(() => null);
  if (pagaCon) fireEvent.change(pagaCon, { target: { value: '50' } });
  elegirBoleta();
  llenarPagaCon();
  await continuarYEnviar();
  fireEvent.click(await screen.findByRole('button', { name: 'Sí, registrar' }));
  await waitFor(() => expect(pedidosApi.crearPedidoAdmin).toHaveBeenCalledTimes(1));
  return vi.mocked(pedidosApi.crearPedidoAdmin).mock.calls[0][0] as any;
}

describe('ModalNuevoPedidoMesa: cliente con cuenta por celular en delivery y para llevar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    respuestaCuenta = { encontrado: false };
    vi.mocked(salonApi.obtenerCarta).mockResolvedValue(cartaMock as any);
    vi.mocked(salonApi.obtenerPlano).mockResolvedValue([] as any);
    vi.mocked(pedidosApi.crearPedidoAdmin).mockResolvedValue(pedidoCreado as any);
    vi.mocked(api.get).mockImplementation(async (ruta: string) => {
      if (ruta.startsWith('/admin/clientes/por-telefono/')) {
        if (respuestaCuenta instanceof Error) throw respuestaCuenta;
        return respuestaCuenta;
      }
      if (ruta.startsWith('/carta/envio')) {
        return { cubierto: true, zona: 'Zona 1', tarifa: 5, gratisDesde: 70 };
      }
      return { items: [] };
    });
  });

  it('Celular encontrado autocompleta el nombre editable y avisa «Cliente registrado»', async () => {
    respuestaCuenta = cuentaAna;
    abrirPaso('Para llevar');

    // El celular va primero (antes que el nombre)
    const cel = screen.getByLabelText(/Celular del cliente/);
    const nombre = screen.getByLabelText('Nombre *') as HTMLInputElement;
    expect(cel.compareDocumentPosition(nombre) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Invitado/ })).toBeNull();

    await escribirCelular('987654321');
    expect(await screen.findByText('Cliente registrado: Ana Pérez')).toBeInTheDocument();
    expect(nombre.value).toBe('Ana Pérez');
    expect(api.get).toHaveBeenCalledWith('/admin/clientes/por-telefono/987654321');

    // Editable: lo que escribe el usuario se respeta
    fireEvent.change(nombre, { target: { value: 'Ana P.' } });
    expect(nombre.value).toBe('Ana P.');
    expect(screen.getByRole('button', { name: 'Continuar a productos →' })).toBeEnabled();
  });

  it('No pisa un nombre que el usuario ya escribió antes de que llegue la cuenta', async () => {
    respuestaCuenta = cuentaAna;
    abrirPaso('Para llevar');
    const nombre = screen.getByLabelText('Nombre *') as HTMLInputElement;
    fireEvent.change(nombre, { target: { value: 'Anita' } });
    await escribirCelular('987654321');
    await screen.findByText('Cliente registrado: Ana Pérez');
    expect(nombre.value).toBe('Anita');
  });

  it('Borrar el celular quita el nombre autocompletado', async () => {
    respuestaCuenta = cuentaAna;
    abrirPaso('Para llevar');
    await escribirCelular('987654321');
    await screen.findByText('Cliente registrado: Ana Pérez');
    await escribirCelular('98765432');
    await waitFor(() => expect((screen.getByLabelText('Nombre *') as HTMLInputElement).value).toBe(''));
    expect(screen.queryByText(/Cliente registrado/)).toBeNull();
  });

  it('Delivery sin celular: no deja continuar; para llevar sí es opcional (sin puntos)', async () => {
    abrirPaso('Delivery');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar a productos →' }));
    expect(screen.getByText(/Escribe el celular del cliente/)).toBeInTheDocument();
  });

  it('Celular sin cuenta: el nombre se escribe a mano', async () => {
    respuestaCuenta = { encontrado: false };
    abrirPaso('Para llevar');

    fireEvent.click(screen.getByRole('button', { name: 'Continuar a productos →' }));
    expect(screen.queryByText(/Escribe el celular del cliente/)).toBeNull();
    expect(screen.getByText('Escribe el nombre del cliente (mínimo 2 letras)')).toBeInTheDocument();

    await escribirCelular('955512345');
    expect(await screen.findByText(/Celular sin cuenta/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar a productos →' }));
    expect(screen.getByText('Escribe el nombre del cliente (mínimo 2 letras)')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre *')).toBeInTheDocument();
  });

  it('celular del personal del equipo: autocompleta solo el nombre, sin puntos y sin clientePartyId al registrar', async () => {
    respuestaCuenta = { encontrado: true, conCuenta: false, esPersonal: true, party: null, nombre: 'Carlos Ruiz', telefono: '987654321', puntos: 0, direcciones: [] };
    abrirPaso('Para llevar');
    await escribirCelular('987654321');

    expect(await screen.findByText('Personal del equipo: Carlos Ruiz')).toBeInTheDocument();
    expect(screen.getByText(/Para crédito o descuento usa «Pedido del personal» al inicio/)).toBeInTheDocument();
    expect((screen.getByLabelText('Nombre *') as HTMLInputElement).value).toBe('Carlos Ruiz');
    expect(screen.queryByTestId('puntos-cliente')).toBeNull();
    expect(screen.queryByText(/Cliente registrado|Cliente sin cuenta/)).toBeNull();

    const payload = await registrarCafe();
    expect(payload.clientePartyId).toBeUndefined();
    expect(payload.clienteTelefono).toBeUndefined();
  });

  it('error 429 muestra un mensaje claro de demasiadas búsquedas', async () => {
    respuestaCuenta = Object.assign(new Error('x'), { statusCode: 429, codigo: 'DEMASIADAS_BUSQUEDAS' });
    abrirPaso('Para llevar');

    await escribirCelular('987654321');

    expect(await screen.findByRole('alert')).toHaveTextContent('Demasiadas búsquedas seguidas');
  });

  it('delivery con cuenta muestra las direcciones anteriores y elegir una rellena la dirección', async () => {
    respuestaCuenta = cuentaAna;
    abrirPaso('Delivery');

    await escribirCelular('987654321');
    await screen.findByText(/Cliente registrado/);

    expect(
      screen.getByText('¿Usar una ubicación anterior?'),
    ).toBeInTheDocument();
    // El formulario de dirección nueva no aparece mientras elige una anterior
    expect(screen.queryByPlaceholderText('Jr. / Av. / Calle y número')).toBeNull();
    expect(screen.getByRole('button', { name: /Dirección nueva/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Av\. Las Palmeras 123/ }));

    expect(screen.getByRole('button', { name: /Av\. Las Palmeras 123/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Continuar a productos →' })).toBeEnabled();
    // Mini mapa en la lista y, al elegir, el pin queda en el mapa del pedido sin mostrar coordenadas
    expect(screen.getAllByTestId('mini-mapa-direccion').length).toBeGreaterThan(0);
    expect(document.querySelector('.leaflet-marker-icon')).not.toBeNull();
    expect(document.body.textContent).not.toMatch(/-12\.046|-77\.042/);

    const pedido = await registrarCafe();
    expect(pedido.modalidad).toBe('DELIVERY');
    expect(pedido.entrega).toEqual(
      expect.objectContaining({
        direccion: 'Av. Las Palmeras 123',
        referencia: 'Portón azul',
        lat: -12.046374,
        lng: -77.042793,
      }),
    );
  });

  it('delivery con cuenta sin direcciones guardadas va directo a la dirección nueva', async () => {
    respuestaCuenta = { ...cuentaAna, direcciones: [] };
    abrirPaso('Delivery');

    await escribirCelular('987654321');
    await screen.findByText(/Cliente registrado/);

    expect(
      screen.queryByText('¿Usar una ubicación anterior?'),
    ).toBeNull();
    expect(screen.getByPlaceholderText('Jr. / Av. / Calle y número')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar a productos →' }));
    expect(screen.getByText('Escribe la dirección o marca el punto en el mapa')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Jr. / Av. / Calle y número')).toHaveFocus();
  });

  it('sin cuenta no envía clienteTelefono y manda el nombre y celular escritos', async () => {
    abrirPaso('Para llevar');

    await escribirCelular('987654321');
    await screen.findByText(/Celular sin cuenta/);
    fireEvent.change(screen.getByLabelText('Nombre *'), { target: { value: 'Ana' } });

    const pedido = await registrarCafe();
    expect(pedido.clienteTelefono).toBeUndefined();
    expect(pedido.cliente).toEqual({ nombre: 'Ana', telefono: '987654321' });
  });

  it('con cuenta envía clienteTelefono, clientePartyId y los datos de la cuenta', async () => {
    respuestaCuenta = cuentaAna;
    abrirPaso('Para llevar');

    await escribirCelular('987654321');
    await screen.findByText(/Cliente registrado/);

    const pedido = await registrarCafe();
    expect(pedido.clienteTelefono).toBe('987654321');
    expect(pedido.clientePartyId).toBe('100');
    expect(pedido.cliente).toEqual({ nombre: 'Ana Pérez', telefono: '987654321' });
    expect(pedido.modalidad).toBe('RECOGER');
  });

  it('sin bloque ¿Quién pide?: el pedido usa la cuenta del celular escrito en el paso de datos', async () => {
    respuestaCuenta = cuentaAna;
    abrirPaso('Para llevar');
    await escribirCelular('987654321');
    await screen.findByText(/Cliente registrado/);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar a productos →' }));
    fireEvent.click(await screen.findByText('Café Americano'));
    fireEvent.change(await screen.findByPlaceholderText('Ej.: Lucía o Mesa 4'), { target: { value: 'Ana' } });
    fireEvent.click(screen.getByText('Agregar al pedido'));
    expect(screen.queryByRole('button', { name: 'Cambiar' })).toBeNull();
    expect(screen.queryByText('¿QUIÉN PIDE?')).toBeNull();

    irAlPago();
    elegirBoleta();
    llenarPagaCon();

    await continuarYEnviar();
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, registrar' }));
    await waitFor(() => expect(pedidosApi.crearPedidoAdmin).toHaveBeenCalledTimes(1));
    const pedido = vi.mocked(pedidosApi.crearPedidoAdmin).mock.calls[0][0] as any;
    expect(pedido.clienteTelefono).toBe('987654321');
    expect(pedido.clientePartyId).toBe('100');
  });
});

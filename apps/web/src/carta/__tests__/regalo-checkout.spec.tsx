import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { api, ErrorApi } from '../../comun/api';
import { CarritoProvider, useCarrito } from '../CarritoContext';
import { FormularioCheckout } from '../FormularioCheckout';
import { CategoriaCarta, DatosLocalCarta, EstadoLocalCarta, LineaCarrito } from '../tipos';
import { OfertaCarta } from '../regaloPromo';
import * as cuentaModulo from '../cuenta/CuentaContext';
import { alEnvio } from './medioPago';

vi.mock('../../comun/api', async () => {
  const real = await vi.importActual<typeof import('../../comun/api')>('../../comun/api');
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});

const estado: EstadoLocalCarta = { abierta: true, motivo: 'OK', texto: 'Abierto', abre: '14:00', cierra: '22:00', pausaAltaDemanda: false, tiempoPrometidoMin: 25, altaDemandaMin: 0 };
const datos: DatosLocalCarta = {
  nombre: 'Caprichos', direccion: 'Av. Las Delicias 123', telefono: '999888777', whatsapp: '999888777', redes: {}, horario: [],
  mediosPago: { efectivo: { activo: true }, yape: { activo: true } }, envioGratisDesde: 70, pedidoMinimo: 0, invitadoPermitido: true,
};

const categorias = [
  { id: 'c1', nombre: 'DONAS', orden: 1, productos: [{ id: '10', nombre: 'Donas Artesanales', disponible: true, grupos: [], sabores: [], tamanos: [{ id: 'md', nombre: 'Media docena', precio: 22, tamanoValorId: 'V-MD' }] }] },
  { id: 'c2', nombre: 'FRAPPES', orden: 2, productos: [{ id: '20', nombre: 'Frappé Oreo', disponible: true, grupos: [], sabores: [], tamanos: [{ id: 'p', nombre: 'Pequeño', precio: 10 }] }] },
] as unknown as CategoriaCarta[];

const promo = {
  id: 'r1', nombre: 'Media docena + Frappé', tipo: 'REGALO', lleva: 1, paga: null, alcanceProductoId: '10', alcanceTamanoValorId: 'V-MD',
  alcanceTamanoNombre: 'Media docena', productoNombre: 'Donas Artesanales', independiente: true,
  regaloProductos: [{ id: '20', nombre: 'Frappé' }, { id: '21', nombre: 'Cappuccino' }], regaloCantidad: 1,
  activo: true, visibleCarta: true, vigenteAhora: true, creadoEn: '',
} as unknown as OfertaCarta;

const paquete = {
  productoId: '10', nombre: 'Donas Artesanales', tamanoId: 'md', tamanoNombre: 'Media docena', precioBase: 22, cantidad: 1, opciones: [],
  ofertaId: 'r1', promoNombre: 'Media docena + Frappé', precioUnitario: 22, subtotal: 22,
} as unknown as Omit<LineaCarrito, 'id' | 'llevar'>;
const regalo = {
  productoId: '20', nombre: 'Frappé Oreo', tamanoId: 'p', tamanoNombre: 'Pequeño', precioBase: 0, cantidad: 1,
  opciones: [{ id: 'entera', nombre: 'Entera', precioExtra: 0, grupoId: 'leche', grupoNombre: 'Leche' }],
  personas: ['Lucía'], nota: 'sin hielo', regaloDeOfertaId: 'r1', esRegalo: true, precioUnitario: 0, subtotal: 0,
} as unknown as Omit<LineaCarrito, 'id' | 'llevar'>;

function Pagina({ lineas }: { lineas: Omit<LineaCarrito, 'id' | 'llevar'>[] }) {
  const { agregarLinea, abrirCheckout } = useCarrito();
  return (
    <div>
      <button
        onClick={() => {
          lineas.forEach((l) => agregarLinea(l));
          abrirCheckout();
        }}
      >
        Abrir pedido
      </button>
      <FormularioCheckout estadoLocal={estado} datosLocal={datos} />
    </div>
  );
}

function abrirPedido(lineas: Omit<LineaCarrito, 'id' | 'llevar'>[]) {
  vi.spyOn(cuentaModulo, 'useCuentaOpcional').mockReturnValue(null);
  render(
    <CarritoProvider>
      <Pagina lineas={lineas} />
    </CarritoProvider>,
  );
  fireEvent.click(screen.getByText('Abrir pedido'));
}

/** Paso 1 con nombre y celular, recoger en el local, y hasta el botón de enviar. */
async function irAEnviar() {
  // Sin sesión, con pedir como invitado encendido, hay que elegir la opción de invitado
  const invitado = screen.queryByRole('button', { name: /Continuar como invitado/i });
  if (invitado) fireEvent.click(invitado);
  fireEvent.change(screen.getByLabelText(/Nombre completo/i), { target: { value: 'Luis' } });
  fireEvent.change(screen.getByLabelText(/Teléfono celular/i), { target: { value: '912345678' } });
  fireEvent.click(screen.getByRole('button', { name: /Recoger en el local/i }));
  fireEvent.click(screen.getByRole('button', { name: /^Continuar$/i }));
  expect(await screen.findByLabelText(/Paso 2: /)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^Continuar$/i }));
  return alEnvio();
}

describe('checkout: el regalo de una promo independiente viaja con sus detalles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // El carrito se guarda en sessionStorage: cada prueba empieza con el carrito vacío
    sessionStorage.clear();
    vi.mocked(api.get).mockImplementation(async (ruta: string) => {
      if (ruta === '/carta/ofertas') return [promo];
      if (ruta === '/carta') return categorias;
      throw new Error(`ruta no esperada: ${ruta}`);
    });
    vi.mocked(api.post).mockImplementation(async (ruta: string) => {
      if (ruta === '/pedidos') throw new ErrorApi('PRUEBA', 'fin de la prueba', 500);
      return {};
    });
  });

  it('envía regaloElegido con producto, tamaño, opciones, «Para …» y nota, y el paquete sin la línea del regalo', async () => {
    abrirPedido([paquete, regalo]);
    fireEvent.click(await irAEnviar());

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/pedidos', expect.anything(), expect.anything()));
    const payload = vi.mocked(api.post).mock.calls.find((c) => c[0] === '/pedidos')![1] as any;
    expect(payload.regaloElegido).toEqual({
      ofertaId: 'r1',
      productoId: '20',
      tamanoId: 'p',
      opciones: ['entera'],
      personas: ['Lucía'],
      nota: 'sin hielo',
    });
    expect(payload.lineas).toHaveLength(1);
    expect(payload.lineas[0]).toMatchObject({ productoId: '10', ofertaId: 'r1' });
  });

  it('el paquete sin regalo elegido no se envía: avisa que falta elegir el regalo', async () => {
    abrirPedido([paquete]);
    fireEvent.click(await irAEnviar());
    await waitFor(() => expect(screen.getByText('Elige tu regalo de «Media docena + Frappé» antes de enviar.')).toBeInTheDocument());
    expect(api.post).not.toHaveBeenCalledWith('/pedidos', expect.anything(), expect.anything());
  });

  it('en la promo independiente no aparece el radio de regalo del checkout (el regalo ya está en el carrito)', async () => {
    abrirPedido([paquete, regalo]);
    await irAEnviar();
    expect(screen.queryByTestId('bloque-regalo')).toBeNull();
  });
});

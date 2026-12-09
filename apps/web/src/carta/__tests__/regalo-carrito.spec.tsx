import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { api } from '../../comun/api';
import { CarritoProvider, useCarrito } from '../CarritoContext';
import { CajonCarrito } from '../CajonCarrito';
import { CategoriaCarta, LineaCarrito } from '../tipos';
import { OfertaCarta } from '../regaloPromo';
import * as cuentaModulo from '../cuenta/CuentaContext';

vi.mock('../../comun/api', async () => {
  const real = await vi.importActual<typeof import('../../comun/api')>('../../comun/api');
  return { ...real, api: { get: vi.fn(async () => []), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});

const categorias = [
  { id: 'c1', nombre: 'DONAS', orden: 1, productos: [{ id: '10', nombre: 'Donas Artesanales', tamanos: [{ id: 'md', nombre: 'Media docena', precio: 22, tamanoValorId: 'V-MD' }] }] },
  { id: 'c2', nombre: 'FRAPPES', orden: 2, productos: [{ id: '20', nombre: 'Frappé Oreo', tamanos: [{ id: 'p', nombre: 'Pequeño', precio: 10 }] }] },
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

/** Carrito real con las líneas dadas, abierto. */
function Carrito({ lineas }: { lineas: Omit<LineaCarrito, 'id' | 'llevar'>[] }) {
  const { agregarLinea, abrirCajon } = useCarrito();
  return (
    <div>
      <button
        onClick={() => {
          lineas.forEach((l) => agregarLinea(l));
          abrirCajon();
        }}
      >
        Abrir carrito
      </button>
      <CajonCarrito estadoLocal={null} ofertas={[promo]} categorias={categorias} />
    </div>
  );
}

function abrir(lineas: Omit<LineaCarrito, 'id' | 'llevar'>[]) {
  vi.spyOn(cuentaModulo, 'useCuentaOpcional').mockReturnValue(null);
  render(
    <CarritoProvider>
      <Carrito lineas={lineas} />
    </CarritoProvider>,
  );
  fireEvent.click(screen.getByText('Abrir carrito'));
}

describe('carrito: la línea de regalo', () => {
  beforeEach(() => {
    sessionStorage.clear();
    // El refresco de stock al abrir el carrito queda pendiente: no cambia estado durante la prueba
    vi.mocked(api.get).mockReturnValue(new Promise(() => {}) as never);
  });

  it('se ve como «🎁 Regalo» con su tamaño, opciones, «Para …», gratis y sin botones de cantidad ni de quitar', () => {
    abrir([paquete, regalo]);
    const tarjeta = screen.getByTestId('linea-regalo');
    expect(within(tarjeta).getByTestId('chip-regalo').textContent).toBe('🎁 REGALO');
    expect(within(tarjeta).getByText('Frappé Oreo')).toBeInTheDocument();
    expect(within(tarjeta).getByTestId('foto-regalo-inicial')).toBeInTheDocument();
    expect(within(tarjeta).getByText('Tamaño: Pequeño')).toBeInTheDocument();
    expect(within(tarjeta).getByText('Entera')).toBeInTheDocument();
    expect(within(tarjeta).getByText('Para: Lucía')).toBeInTheDocument();
    expect(within(tarjeta).getByText('Gratis')).toBeInTheDocument();
    expect(within(tarjeta).queryByRole('button', { name: 'Quitar' })).toBeNull();
    expect(within(tarjeta).queryByRole('button', { name: /uno/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Agregar uno más a Frappé Oreo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Quitar uno a Frappé Oreo' })).toBeNull();
  });

  it('quitar la línea del paquete quita también su regalo', () => {
    abrir([paquete, regalo]);
    expect(screen.getByTestId('linea-regalo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar' }));
    expect(screen.queryByTestId('linea-regalo')).toBeNull();
    expect(screen.queryByText('Donas Artesanales')).toBeNull();
  });

  it('con el paquete sin regalo, avisa que falta elegirlo y ofrece elegir', () => {
    abrir([paquete]);
    expect(screen.getByTestId('falta-regalo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Elegir regalo' }));
    expect(screen.getByRole('dialog', { name: 'Elige tu regalo' })).toBeInTheDocument();
  });

  it('«Cambiar regalo» quita el regalo actual y vuelve a abrir el paso de elegir (el paquete se queda)', () => {
    abrir([paquete, regalo]);
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar regalo' }));
    expect(screen.getByRole('dialog', { name: 'Elige tu regalo' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    // Al volver al carrito, el paquete sigue y ya no tiene regalo
    expect(screen.getByText('Donas Artesanales')).toBeInTheDocument();
    expect(screen.queryByTestId('linea-regalo')).toBeNull();
    expect(screen.getByTestId('falta-regalo')).toBeInTheDocument();
  });

  it('con dos paquetes: cada regalo va dentro de su paquete, sin selector de cantidad, y quitar un paquete deja el otro entero', () => {
    const paq = (id: string) => ({ ...paquete, paqueteId: id, cantidad: 2, subtotal: 44 }) as Omit<LineaCarrito, 'id' | 'llevar'>;
    const reg = (id: string, nombre: string) => ({ ...regalo, nombre, regaloDePaqueteId: id }) as Omit<LineaCarrito, 'id' | 'llevar'>;
    abrir([paq('A'), reg('A', 'Regalo de A'), paq('B'), reg('B', 'Regalo de B')]);
    expect(screen.getAllByTestId('linea-regalo')).toHaveLength(2);
    expect(screen.getAllByTestId('paquete-cerrado').map((e) => e.textContent)).toEqual(['📦 Paquete de 2', '📦 Paquete de 2']);
    expect(screen.queryByRole('button', { name: /Agregar uno más a Donas/ })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Quitar' })[0]);
    expect(screen.getAllByTestId('linea-regalo')).toHaveLength(1);
    expect(screen.getByText('Regalo de B')).toBeInTheDocument();
    expect(screen.queryByText('Regalo de A')).toBeNull();
  });
});

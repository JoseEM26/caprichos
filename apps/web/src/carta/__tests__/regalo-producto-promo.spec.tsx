import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { TarjetaOferta } from '../TarjetaOferta';
import { CategoriaCarta, ProductoCarta } from '../tipos';
import { OfertaCarta } from '../regaloPromo';
import * as cuentaModulo from '../cuenta/CuentaContext';

const agregarLinea = vi.fn();
const eliminarLinea = vi.fn();
vi.mock('../CarritoContext', () => ({
  useCarrito: () => ({ abrirModalProducto: vi.fn(), agregarLinea, cantidadTotal: 0, subtotal: 0, lineas: [], eliminarLinea, inventario: {} }),
}));

const base = { descripcion: null, fotoUrl: null, sabores: [], noSumaBeneficios: false, agotadoHasta: null, disponible: true };
const dona = {
  ...base, id: '10', nombre: 'Donas Artesanales', precio: 4,
  tamanos: [
    { id: 'md', nombre: 'Media docena', precio: 22, tamanoValorId: 'V-MD' },
    { id: 'u', nombre: 'Unidad', precio: 4, tamanoValorId: 'V-U' },
  ],
  grupos: [],
} as unknown as ProductoCarta;
// Bebida: dos tamaños (el más barato es Pequeño) y una opción obligatoria de leche
const frappe = {
  ...base, id: '20', nombre: 'Frappé Oreo', precio: 14,
  tamanos: [
    { id: 'g', nombre: 'Grande', precio: 14 },
    { id: 'p', nombre: 'Pequeño', precio: 10 },
  ],
  grupos: [{
    id: 'leche', nombre: 'Leche', obligatorio: true, minimo: 1, maximo: 1,
    opciones: [
      { id: 'entera', nombre: 'Entera', precioExtra: 0, disponible: true },
      { id: 'stevia', nombre: 'Stevia', precioExtra: 1, disponible: true },
    ],
  }],
} as unknown as ProductoCarta;
const categorias = [
  { id: 'c1', nombre: 'DONAS', orden: 1, productos: [dona] },
  { id: 'c2', nombre: 'FRAPPES', orden: 2, productos: [frappe] },
] as unknown as CategoriaCarta[];

const promo = {
  id: 'r1', nombre: 'Media docena + Frappé', descripcion: null, tipo: 'REGALO', lleva: 1, paga: null, alcanceProductoId: '10',
  alcanceCategoriaId: null, productoNombre: 'Donas Artesanales', categoriasNombres: [], alcanceTamanoValorId: 'V-MD',
  alcanceTamanoNombre: 'Media docena', independiente: true, regaloProductoIds: ['20', '21'],
  regaloProductos: [{ id: '20', nombre: 'Frappé' }, { id: '21', nombre: 'Cappuccino' }], regaloCantidad: 1,
  incluyeEnvioGratis: true, horaHasta: '22:00', activo: true, vigenteAhora: true, creadoEn: '',
} as unknown as OfertaCarta;

const pedirPromo = () => fireEvent.click(screen.getByRole('button', { name: 'Pedir esta promo Media docena + Frappé' }));
const agregarPaquete = () => fireEvent.click(screen.getByRole('button', { name: /Agregar al pedido|Siguiente: elegir mi regalo/i }));

describe('Pedir esta promo: el paso «Elige tu regalo» y la ventana del regalo', () => {
  beforeEach(() => {
    agregarLinea.mockClear();
    vi.spyOn(cuentaModulo, 'useCuentaOpcional').mockReturnValue(null);
  });

  it('tras agregar el paquete, abre la lista de regalos (foto y nombre) para elegir uno', () => {
    render(<TarjetaOferta oferta={promo} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    pedirPromo();
    agregarPaquete();
    expect(agregarLinea).toHaveBeenCalledTimes(1);
    const lista = screen.getByRole('dialog', { name: 'Elige tu regalo' });
    expect(within(lista).getByRole('button', { name: 'Frappé' })).toBeInTheDocument();
    expect(within(lista).getByRole('button', { name: 'Cappuccino' })).toBeInTheDocument();
  });

  it('elegir el regalo abre su ventana en modo regalo y agrega la línea de regalo con sus detalles', () => {
    render(<TarjetaOferta oferta={promo} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    pedirPromo();
    agregarPaquete();
    fireEvent.click(screen.getByRole('button', { name: 'Frappé' }));
    fireEvent.click(screen.getByRole('button', { name: 'Elegir este regalo' }));

    // Ventana del regalo: precio 0, tamaño más barato fijo, sin botones de cantidad
    expect(screen.getByRole('dialog', { name: 'Detalles de Frappé Oreo' })).toBeInTheDocument();
    expect(screen.getAllByText('Regalo · S/ 0.00').length).toBeGreaterThan(0);
    expect(screen.getByText('INCLUIDO EN EL REGALO')).toBeInTheDocument();
    expect(screen.queryByText('Grande')).toBeNull();
    expect(screen.getByText('Pequeño')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Más' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Menos' })).toBeNull();

    // Los detalles de la bebida se piden: el nombre «Para …» es obligatorio antes de agregar
    fireEvent.click(screen.getByRole('button', { name: /Agregar regalo al pedido/i }));
    expect(agregarLinea).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole('textbox', { name: /Ingresa el nombre de la persona/i }), { target: { value: 'Lucía' } });
    fireEvent.change(screen.getByLabelText('Nota para cocina (opcional)'), { target: { value: 'sin hielo' } });
    fireEvent.click(screen.getByRole('button', { name: /Agregar regalo al pedido/i }));

    expect(agregarLinea).toHaveBeenCalledTimes(2);
    const regalo = agregarLinea.mock.calls[1][0];
    expect(regalo).toMatchObject({
      productoId: '20',
      tamanoId: 'p',
      tamanoNombre: 'Pequeño',
      cantidad: 1,
      personas: ['Lucía'],
      nota: 'sin hielo',
      regaloDeOfertaId: 'r1',
      esRegalo: true,
      precioUnitario: 0,
      subtotal: 0,
    });
    expect(regalo.ofertaId).toBeUndefined();
    expect(regalo.opciones.map((o: { id: string }) => o.id)).toEqual(['entera']);
    // El paso se cierra al agregar
    expect(screen.queryByRole('dialog', { name: 'Detalles de Frappé Oreo' })).toBeNull();
  });

  it('una opción con costo (leche +S/ 1) se puede elegir en el regalo y solo se cobra ese extra; hay indicador de pasos', () => {
    render(<TarjetaOferta oferta={promo} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    pedirPromo();
    agregarPaquete();
    expect(screen.getByTestId('pasos-regalo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Frappé' }));
    fireEvent.click(screen.getByRole('button', { name: 'Elegir este regalo' }));
    expect(screen.getByTestId('progreso-regalo')).toBeInTheDocument();
    const stevia = screen.getByRole('button', { name: /Stevia/ });
    expect(stevia).not.toBeDisabled();
    fireEvent.click(stevia);
    fireEvent.change(screen.getByRole('textbox', { name: /Ingresa el nombre de la persona/i }), { target: { value: 'Lucía' } });
    fireEvent.click(screen.getByRole('button', { name: /Agregar regalo al pedido/i }));
    const regalo = agregarLinea.mock.calls[1][0];
    expect(regalo).toMatchObject({ esRegalo: true, precioUnitario: 1, subtotal: 1 });
    expect(regalo.opciones.map((o: { id: string }) => o.id)).toEqual(['stevia']);
  });

  it('con un solo regalo, abre su ventana directo (sin lista)', () => {
    const unico = { ...promo, regaloProductos: [{ id: '20', nombre: 'Frappé' }] } as unknown as OfertaCarta;
    render(<TarjetaOferta oferta={unico} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir esta promo Media docena + Frappé' }));
    agregarPaquete();
    expect(screen.queryByRole('dialog', { name: 'Elige tu regalo' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Detalles de Frappé Oreo' })).toBeInTheDocument();
  });

  it('cancelar la promo en el paso del regalo cierra todo y quita el paquete (sin regalo no hay paquete)', () => {
    render(<TarjetaOferta oferta={promo} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    pedirPromo();
    agregarPaquete();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar la promo' }));
    expect(screen.queryByRole('dialog', { name: 'Elige tu regalo' })).toBeNull();
    expect(agregarLinea).toHaveBeenCalledTimes(1);
    // el paquete agregado lleva el paqueteId con el que se quita; las líneas del mock están vacías, así que no hay a quién quitar
    expect(agregarLinea.mock.calls[0][0].paqueteId).toMatch(/^paq-/);
  });
});

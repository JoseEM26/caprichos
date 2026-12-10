import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TarjetaOferta } from '../TarjetaOferta';
import { CategoriaCarta, ProductoCarta } from '../tipos';
import { OfertaCarta } from '../regaloPromo';
import * as cuentaModulo from '../cuenta/CuentaContext';

const agregarLinea = vi.fn();
const abrirCajon = vi.fn();
let inventario: Record<string, any> = {};
vi.mock('../CarritoContext', () => ({
  useCarrito: () => ({ abrirModalProducto: vi.fn(), agregarLinea, abrirCajon, cantidadTotal: 0, subtotal: 0, lineas: [], eliminarLinea: vi.fn(), inventario }),
}));

const vacio = { descripcion: null, fotoUrl: null, sabores: [], grupos: [], noSumaBeneficios: false, agotadoHasta: null };
const carrot = { ...vacio, id: '8', nombre: 'Carrot Cake', precio: 16, disponible: true, tamanos: [{ id: 't1', nombre: 'Porción', precio: 16, tamanoValorId: 'V-P' }] } as unknown as ProductoCarta;
const frappe = { ...vacio, id: '30', nombre: 'Frappé', precio: 14, disponible: true, tamanos: [], sabores: [{ id: 's1', nombre: 'Oreo', disponible: true }] } as unknown as ProductoCarta;
const categorias = [{ id: 'c1', nombre: 'Postres', orden: 1, productos: [carrot] }, { id: 'c2', nombre: 'FRAPPES', orden: 2, productos: [frappe] }] as unknown as CategoriaCarta[];

const promo = {
  id: '15', nombre: '¡EL 3ER CARROT CAKE DE REGALO!', descripcion: null, tipo: 'REGALO', lleva: 2, paga: null, alcanceProductoId: '8',
  alcanceCategoriaId: null, productoNombre: 'Carrot Cake', categoriasNombres: [], alcanceTamanoValorId: 'V-P', alcanceTamanoNombre: 'Porción',
  independiente: true, regaloProductoIds: ['8'], regaloProductos: [{ id: '8', nombre: 'Carrot Cake' }], regaloCantidad: 1, regaloTamanoValorId: 'V-P',
  incluyeEnvioGratis: true, activo: true, vigenteAhora: true, creadoEn: '',
} as unknown as OfertaCarta;

describe('Promo «el 3.º de regalo» del mismo producto', () => {
  beforeEach(() => {
    agregarLinea.mockClear();
    abrirCajon.mockClear();
    inventario = {};
    vi.spyOn(cuentaModulo, 'useCuentaOpcional').mockReturnValue(null);
  });

  it('un toque: entran 2 que paga y 1 gratis al carrito, unidos por el mismo paquete, y se abre el carrito', () => {
    render(<TarjetaOferta oferta={promo} productos={[carrot]} categorias={categorias} esMovilPreview={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir esta promo ¡EL 3ER CARROT CAKE DE REGALO!' }));
    expect(agregarLinea).toHaveBeenCalledTimes(2);
    const [paga, regalo] = agregarLinea.mock.calls.map((c) => c[0]);
    expect(paga).toMatchObject({ productoId: '8', cantidad: 2, ofertaId: '15', precioUnitario: 16, subtotal: 32, tamanoId: 't1' });
    expect(regalo).toMatchObject({ productoId: '8', cantidad: 1, esRegalo: true, regaloDeOfertaId: '15', precioUnitario: 0, subtotal: 0, tamanoId: 't1' });
    expect(regalo.regaloDePaqueteId).toBe(paga.paqueteId);
    expect(abrirCajon).toHaveBeenCalledTimes(1);
  });

  it('el botón dice lo que pasa: Agregar 2 + 1 gratis', () => {
    render(<TarjetaOferta oferta={promo} productos={[carrot]} categorias={categorias} esMovilPreview={false} />);
    expect(screen.getByTestId('pedir-promo').textContent).toContain('Agregar 2 + 1 gratis');
  });

  it('con un regalo distinto (frappés de otros sabores) no entra solo: se abre la ventana para elegir', () => {
    const otra = { ...promo, id: '16', alcanceProductoId: '30', alcanceTamanoValorId: null, regaloProductoIds: ['30'], regaloProductos: [{ id: '30', nombre: 'Frappé' }] } as unknown as OfertaCarta;
    render(<TarjetaOferta oferta={otra} productos={[frappe]} categorias={categorias} esMovilPreview={false} />);
    fireEvent.click(screen.getByRole('button', { name: /Pedir esta promo/ }));
    expect(agregarLinea).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('una promo desactivada no se puede pedir y dice por qué', () => {
    render(<TarjetaOferta oferta={{ ...promo, activo: false } as OfertaCarta} productos={[carrot]} categorias={categorias} esMovilPreview={false} />);
    expect((screen.getByTestId('pedir-promo') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('motivo-no-pedir').textContent).toContain('No disponible');
  });

  it('el texto de la tarjeta lo dice claro: llevas 3, pagas 2 y el 3.º va gratis', () => {
    render(<TarjetaOferta oferta={promo} productos={[carrot]} categorias={categorias} esMovilPreview={false} />);
    expect(screen.getByTestId('paquete-promo').textContent).toContain('Llevas 3 Carrot Cake y pagas solo 2 (s/ 32) · ¡el 3.º va GRATIS!');
  });

  it('producto con conteo de stock (carrot cake): entra directo si alcanza para las 3 unidades', () => {
    const conConteo = { ...carrot, controlaStock: true, quedan: 8 } as unknown as ProductoCarta;
    inventario = { '8': { controlaStock: true, quedan: 8, disponible: true } };
    render(<TarjetaOferta oferta={promo} productos={[conConteo]} categorias={categorias} esMovilPreview={false} />);
    fireEvent.click(screen.getByRole('button', { name: /Pedir esta promo/ }));
    expect(agregarLinea).toHaveBeenCalledTimes(2);
  });

  it('con conteo de stock que no alcanza para las 3, no entra solo: se abre la ventana que muestra el tope', () => {
    const conConteo = { ...carrot, controlaStock: true, quedan: 2 } as unknown as ProductoCarta;
    inventario = { '8': { controlaStock: true, quedan: 2, disponible: true } };
    render(<TarjetaOferta oferta={promo} productos={[conConteo]} categorias={categorias} esMovilPreview={false} />);
    fireEvent.click(screen.getByRole('button', { name: /Pedir esta promo/ }));
    expect(agregarLinea).not.toHaveBeenCalled();
  });
});

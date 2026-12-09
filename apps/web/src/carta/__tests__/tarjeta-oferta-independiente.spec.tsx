import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TarjetaOferta } from '../TarjetaOferta';
import { CategoriaCarta, ProductoCarta } from '../tipos';
import { OfertaCarta } from '../regaloPromo';
import * as cuentaModulo from '../cuenta/CuentaContext';

const agregarLinea = vi.fn();
const eliminarLinea = vi.fn();
let inventario: Record<string, unknown> = {};
vi.mock('../CarritoContext', () => ({
  useCarrito: () => ({ abrirModalProducto: vi.fn(), agregarLinea, cantidadTotal: 0, subtotal: 0, lineas: [], eliminarLinea, inventario }),
}));

const opcionesVacias = { descripcion: null, fotoUrl: null, sabores: [], grupos: [], noSumaBeneficios: false, agotadoHasta: null };
const dona = {
  ...opcionesVacias, id: '10', nombre: 'Donas Artesanales', precio: 4, disponible: true,
  tamanos: [
    { id: 'md', nombre: 'Media docena', precio: 22, tamanoValorId: 'V-MD' },
    { id: 'u', nombre: 'Unidad', precio: 4, tamanoValorId: 'V-U' },
  ],
} as unknown as ProductoCarta;
const categorias = [{ id: 'c1', nombre: 'Donas', orden: 1, productos: [dona] }] as unknown as CategoriaCarta[];

const base = {
  id: 'r1', nombre: 'Media docena + Frappé', descripcion: null, tipo: 'REGALO', lleva: 1, paga: null, alcanceProductoId: '10',
  alcanceCategoriaId: null, productoNombre: 'Donas Artesanales', categoriasNombres: [], alcanceTamanoValorId: 'V-MD',
  alcanceTamanoNombre: 'Media docena', independiente: true, regaloProductoIds: ['20', '21'],
  regaloProductos: [{ id: '20', nombre: 'Frappé' }, { id: '21', nombre: 'Cappuccino' }], regaloCantidad: 1,
  incluyeEnvioGratis: true, horaHasta: '22:00', activo: true, vigenteAhora: true, creadoEn: '',
} as unknown as OfertaCarta;

describe('TarjetaOferta de promo independiente', () => {
  beforeEach(() => {
    agregarLinea.mockClear();
    inventario = {};
    vi.spyOn(cuentaModulo, 'useCuentaOpcional').mockReturnValue(null);
  });

  it('muestra el paquete, el precio, el regalo, el delivery gratis y la hora', () => {
    render(<TarjetaOferta oferta={base} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    const paquete = screen.getByTestId('paquete-promo').textContent ?? '';
    expect(paquete).toMatch(/1 × Media docena de Donas Artesanales · s\/ 22 → de regalo: Frappé o Cappuccino · Hasta las 22:00/);
    expect(screen.getByText('s/ 22')).toBeTruthy();
    expect(screen.getByTestId('etiqueta-delivery-gratis')).toBeTruthy();
  });

  it('«Pedir esta promo» abre el producto con la presentación de la promo y agrega la línea con su ofertaId', () => {
    render(<TarjetaOferta oferta={base} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir esta promo Media docena + Frappé' }));
    fireEvent.click(screen.getByRole('button', { name: /Agregar al pedido|Siguiente: elegir mi regalo/i }));
    expect(agregarLinea).toHaveBeenCalledTimes(1);
    const linea = agregarLinea.mock.calls[0][0];
    expect(linea.productoId).toBe('10');
    expect(linea.tamanoId).toBe('md');
    expect(linea.tamanoNombre).toBe('Media docena');
    expect(linea.cantidad).toBe(1);
    expect(linea.ofertaId).toBe('r1');
    expect(linea.promoNombre).toBe('Media docena + Frappé');
    expect(linea.precioUnitario).toBe(22);
  });

  it('la ventana de la promo se monta fuera de la tarjeta (la tarjeta se mueve con transform al pasar el mouse y encerraba la ventana fija)', () => {
    render(<TarjetaOferta oferta={base} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir esta promo Media docena + Frappé' }));
    const agregar = screen.getByRole('button', { name: /Agregar al pedido|Siguiente: elegir mi regalo/i });
    expect(agregar.closest('article')).toBeNull();
    expect(document.body.contains(agregar)).toBe(true);
  });

  it('con la promo, la presentación queda fija: no se ofrece Unidad ni otra', () => {
    render(<TarjetaOferta oferta={base} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir esta promo Media docena + Frappé' }));
    const opciones = screen.getAllByTestId('tamano-fijo-promo');
    expect(opciones).toHaveLength(1);
    expect(opciones[0].textContent).toContain('Media docena');
    expect(screen.queryByText(/Unidad/)).toBeNull();
    expect(screen.getByText('FIJO EN LA PROMO')).toBeInTheDocument();
  });

  it('el producto agotado deshabilita el botón con el motivo', () => {
    inventario = { '10': { controlaStock: true, quedan: 0, disponible: false } };
    render(<TarjetaOferta oferta={base} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    expect((screen.getByTestId('pedir-promo') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('motivo-no-pedir').textContent).toBe('Agotado por ahora');
  });

  it('si el tamaño exigido no está en el menú, deshabilita con el motivo', () => {
    render(<TarjetaOferta oferta={{ ...base, alcanceTamanoValorId: 'V-NO', alcanceTamanoNombre: 'Docena' } as OfertaCarta} productos={[dona]} categorias={categorias} esMovilPreview={false} />);
    expect((screen.getByTestId('pedir-promo') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('motivo-no-pedir').textContent).toBe('No hay Docena en el menú');
  });
});

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TarjetaOferta } from '../TarjetaOferta';
import { OfertaItem } from '../../admin/ofertas/ofertasApi';

vi.mock('../CarritoContext', () => ({
  useCarrito: () => ({ abrirModalProducto: vi.fn(), cantidadTotal: 0, subtotal: 0, lineas: [], inventario: {} }),
}));

const base = { id: 'r1', nombre: 'Regalo por 6 donas', descripcion: null, lleva: 6, paga: null, alcanceProductoId: '10', alcanceCategoriaId: null, descuentoTipo: null, descuentoValor: null, compraMinima: null, dias: [], horaDesde: null, horaHasta: '22:00', fechaDesde: null, fechaHasta: null, canales: ['CARTA'], limiteUsos: null, usosActuales: 0, noSumaBeneficios: false, orden: 1, activo: true, creadoEn: '', vigenteAhora: true, productoNombre: 'Donas', categoriasNombres: [], regaloProductos: [{ id: '20', nombre: 'Frappé' }, { id: '21', nombre: 'Cappuccino' }], regaloProductoIds: ['20', '21'], regaloCantidad: 1 } as unknown as OfertaItem;

describe('TarjetaOferta de REGALO', () => {
  it('muestra el regalo, la hora de fin y el chip de delivery gratis', () => {
    render(<TarjetaOferta oferta={{ ...base, tipo: 'REGALO', incluyeEnvioGratis: true }} productos={[]} categorias={[]} esMovilPreview={false} />);
    expect(screen.getByText('🎁 Regalo')).toBeTruthy();
    expect(screen.getByTestId('texto-regalo').textContent).toMatch(/Compra 6 × Donas y llévate de regalo: Frappé o Cappuccino/);
    expect(screen.getByTestId('texto-regalo').textContent).toMatch(/Hasta las 22:00/);
    expect(screen.getByTestId('etiqueta-delivery-gratis').textContent).toBe('+ Delivery gratis');
  });

  it('sin delivery gratis no muestra el chip', () => {
    render(<TarjetaOferta oferta={{ ...base, tipo: 'REGALO', incluyeEnvioGratis: false }} productos={[]} categorias={[]} esMovilPreview={false} />);
    expect(screen.queryByTestId('etiqueta-delivery-gratis')).toBeNull();
  });

  it('un combo con delivery gratis también muestra el chip', () => {
    const combo = { ...base, tipo: 'COMBO', regaloProductos: undefined, combosPrecio: [{ tamanoNombre: 'Regular', precio: 33 }], incluyeEnvioGratis: true } as unknown as OfertaItem;
    render(<TarjetaOferta oferta={combo} productos={[]} categorias={[]} esMovilPreview={false} />);
    expect(screen.getByTestId('etiqueta-delivery-gratis')).toBeTruthy();
  });
});

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { ElegirRegaloPromo } from '../ElegirRegaloPromo';
import { TarjetaOferta } from '../TarjetaOferta';
import { FotoRegalo } from '../FotoRegalo';
import { CategoriaCarta, ProductoCarta } from '../tipos';
import { OfertaCarta } from '../regaloPromo';
import type { OfertaItem } from '../../admin/ofertas/ofertasApi';

vi.mock('../CarritoContext', () => ({
  useCarrito: () => ({ abrirModalProducto: vi.fn(), agregarLinea: vi.fn(), cantidadTotal: 0, subtotal: 0, lineas: [], inventario: {} }),
}));

const prod = (id: string, nombre: string, fotoUrl: string | null, tamanos: { nombre: string; precio: number }[] = []) =>
  ({
    id, nombre, descripcion: null, fotoUrl, precio: 10, sabores: [], grupos: [], noSumaBeneficios: false, agotadoHasta: null, disponible: true,
    tamanos: tamanos.map((t, i) => ({ id: `${id}-t${i}`, nombre: t.nombre, precio: t.precio })),
  }) as unknown as ProductoCarta;

const categorias = [
  { id: 'c-fr', nombre: 'FRAPPES', orden: 1, productos: [prod('20', 'Frappé Oreo', 'https://img/oreo.jpg', [{ nombre: 'Regular 12 oz', precio: 10 }, { nombre: 'Grande 16 oz', precio: 14 }])] },
  { id: 'c-ca', nombre: 'CALIENTES', orden: 2, productos: [prod('21', 'Cappuccino', null, [{ nombre: 'Regular 12 oz', precio: 9 }])] },
] as unknown as CategoriaCarta[];

// Promo con categorías FRAPPES y CALIENTES; los productos expandidos ya vienen del servidor
const ofertaCategorias = {
  id: 'r9', tipo: 'REGALO', nombre: 'Media docena + bebida', independiente: true, lleva: 1, regaloCantidad: 1,
  regaloCategoriaIds: ['c-fr', 'c-ca'], regaloProductoIds: [], regaloProductos: [{ id: '20', nombre: 'Frappé Oreo' }, { id: '21', nombre: 'Cappuccino' }],
  activo: true, visibleCarta: true, vigenteAhora: true, creadoEn: '',
} as unknown as OfertaCarta;

describe('ElegirRegaloPromo con categorías', () => {
  it('dice exactamente qué es libre, con los nombres reales de las categorías', () => {
    render(<ElegirRegaloPromo oferta={ofertaCategorias} categorias={categorias} onCerrar={vi.fn()} />);
    const dialogo = screen.getByRole('dialog', { name: 'Elige tu regalo' });
    expect(within(dialogo).getByText('Elige 1 bebida de la categoría FRAPPES o CALIENTES')).toBeInTheDocument();
    expect(within(dialogo).getByText(/Incluye la presentación más pequeña \(Regular 12 oz\) sin costo/)).toBeInTheDocument();
  });

  it('agrupa por categoría, con chip, foto o inicial y «Regalo · S/ 0.00»', () => {
    render(<ElegirRegaloPromo oferta={ofertaCategorias} categorias={categorias} onCerrar={vi.fn()} />);
    // subtítulo de grupo y chip de categoría llevan el mismo texto
    expect(screen.getAllByText('FRAPPES').length).toBeGreaterThan(1);
    expect(screen.getAllByText('CALIENTES').length).toBeGreaterThan(1);
    const frappe = screen.getByRole('button', { name: 'Frappé Oreo' });
    expect(within(frappe).getByText('Regalo · S/ 0.00')).toBeInTheDocument();
    expect(within(frappe).getByText('Incluye: Regular 12 oz')).toBeInTheDocument();
    expect(within(frappe).getByTestId('foto-regalo').getAttribute('src')).toBe('https://img/oreo.jpg');
    // Cappuccino no tiene foto: se ve su inicial dorada
    expect(within(screen.getByRole('button', { name: 'Cappuccino' })).getByTestId('foto-regalo-inicial').textContent).toBe('C');
  });

  it('el botón «Elegir este regalo» queda deshabilitado hasta elegir, y «Ahora no» cierra', () => {
    const onCerrar = vi.fn();
    render(<ElegirRegaloPromo oferta={ofertaCategorias} categorias={categorias} onCerrar={onCerrar} />);
    const elegir = screen.getByRole('button', { name: 'Elegir este regalo' });
    expect((elegir as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cappuccino' }));
    expect((elegir as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Ahora no' }));
    expect(onCerrar).toHaveBeenCalledTimes(1);
  });

  it('con productos sueltos y categoría dice «de estos productos o de la categoría»', () => {
    const mezcla = { ...ofertaCategorias, regaloProductoIds: ['20'] } as unknown as OfertaCarta;
    render(<ElegirRegaloPromo oferta={mezcla} categorias={categorias} onCerrar={vi.fn()} />);
    expect(screen.getByText('Elige 1 de estos productos o de la categoría FRAPPES o CALIENTES')).toBeInTheDocument();
  });
});

describe('ventana del regalo: banner y foto', () => {
  it('con un solo regalo abre la ventana con el banner «Tu regalo», la foto grande y sin extras con costo', () => {
    const unico = { ...ofertaCategorias, regaloProductos: [{ id: '20', nombre: 'Frappé Oreo' }] } as unknown as OfertaCarta;
    render(<ElegirRegaloPromo oferta={unico} categorias={categorias} onCerrar={vi.fn()} />);
    expect(screen.getByTestId('aviso-regalo').textContent).toBe('🎁 Tu regalo de la promo «Media docena + bebida» · incluye Regular 12 oz · S/ 0.00');
    expect(screen.getByRole('img', { name: 'Frappé Oreo' })).toBeInTheDocument();
  });
});

describe('tarjeta de la promo REGALO: fotos de los regalos', () => {
  const muchos = Array.from({ length: 5 }, (_, i) => ({ id: String(30 + i), nombre: `Bebida ${i}` }));
  const oferta = {
    id: 'r8', tipo: 'REGALO', nombre: 'Compra 6 y llévate una bebida', descripcion: null, lleva: 6, paga: null, alcanceProductoId: null,
    alcanceCategoriaId: null, descuentoTipo: null, descuentoValor: null, compraMinima: null, dias: [], horaDesde: null, horaHasta: null,
    fechaDesde: null, fechaHasta: null, canales: ['CARTA'], limiteUsos: null, usosActuales: 0, noSumaBeneficios: false, orden: 1,
    activo: true, creadoEn: '', vigenteAhora: true, productoNombre: 'Donas', categoriasNombres: [], regaloProductos: muchos,
    regaloCategoriaIds: ['c-fr', 'c-ca'], regaloProductoIds: [], regaloCantidad: 1,
  } as unknown as OfertaItem;

  it('muestra hasta 3 miniaturas, «+N más» y dice la elección de la categoría', () => {
    const cats = [
      ...categorias,
      { id: 'c-x', nombre: 'Frozen', orden: 3, productos: [] },
    ] as unknown as CategoriaCarta[];
    render(<TarjetaOferta oferta={oferta} productos={[]} categorias={cats} esMovilPreview={false} />);
    const fila = screen.getByTestId('de-regalo');
    expect(within(fila).getAllByTestId(/foto-regalo/)).toHaveLength(3);
    expect(screen.getByTestId('mas-regalos').textContent).toBe('+2 más');
    expect(screen.getByTestId('elige-regalo').textContent).toBe('1 bebida a elegir de FRAPPES y CALIENTES');
  });
});

describe('FotoRegalo', () => {
  it('sin foto dibuja la inicial del nombre', () => {
    render(<FotoRegalo nombre="cappuccino" />);
    expect(screen.getByTestId('foto-regalo-inicial').textContent).toBe('C');
  });
});

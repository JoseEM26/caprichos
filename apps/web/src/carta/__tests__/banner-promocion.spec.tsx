import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CartaVistaPrevia } from '../CartaPublica';
import type { VistaPreviaCarta } from '../CartaPublica';
import type { OfertaItem } from '../../admin/ofertas/ofertasApi';

const mockAbrirModal = vi.fn();
vi.mock('../CarritoContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../CarritoContext')>()),
  useCarrito: () => ({ abrirModalProducto: mockAbrirModal, cantidadTotal: 0, subtotal: 0, lineas: [], inventario: {}, aplicarCarta: () => {} }),
}));

const oferta = (over: Partial<OfertaItem>): OfertaItem =>
  ({ id: '5', tipo: 'REGALO', nombre: 'SOLO HOY 6 DONUTS', canales: ['CARTA'], dias: [], orden: 1, activo: true, visibleCarta: true, vigenteAhora: true, creadoEn: '2026-10-22T05:39:18.163Z', ...over }) as OfertaItem;

const producto = { id: '10', nombre: 'DÚO PARA COMPARTIR', fotoUrl: null, precio: 30, tamanos: [], grupos: [], sabores: [], disponible: true, descripcion: null, noSumaBeneficios: false, agotadoHasta: null };

const datos = (ofertas: OfertaItem[], enlace: any): VistaPreviaCarta => ({
  categorias: [{ id: '1', nombre: 'COMBOS', orden: 1, productos: [producto] }] as any,
  ofertas,
  estadoLocal: null,
  datosLocal: null,
  contenido: {
    decoracion: 'NINGUNO', organizacion: 'SECCIONES', paleta: {}, novedades: [], destacadas: [], rankingMes: [],
    banner: { activo: true, modo: 'IMAGENES', intervaloSeg: 5, imagenes: [{ id: 'b1', url: '/b.webp', alt: 'Banner promo', activo: true, enlace }] },
  } as any,
});
const pintar = (d: VistaPreviaCarta) => render(<MemoryRouter><CartaVistaPrevia datos={d} movil={false} /></MemoryRouter>);
const tocar = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Banner promo' })); await new Promise((r) => setTimeout(r, 150)); });

describe('Carta: banner que lleva a una promoción', () => {
  beforeEach(() => mockAbrirModal.mockClear());

  it('una promoción vigente lleva a la sección Promociones, donde sigue su tarjeta', async () => {
    pintar(datos([oferta({})], { tipo: 'OFERTA', valor: '5' }));
    await tocar();
    expect(screen.getByTestId('categoria-promociones')).toBeInTheDocument();
    expect(screen.getByTestId('oferta-5')).toBeInTheDocument();
    expect(mockAbrirModal).not.toHaveBeenCalled();
  });

  it('un combo con producto propio abre la ventana de ese producto', async () => {
    pintar(datos([oferta({ id: '6', tipo: 'COMBO', alcanceProductoId: '10' })], { tipo: 'OFERTA', valor: '6' }));
    await tocar();
    expect(mockAbrirModal).toHaveBeenCalledWith(expect.objectContaining({ id: '10' }));
  });

  it('una promoción que ya no existe o está desactivada cae a la carta sin error', async () => {
    pintar(datos([oferta({ activo: false })], { tipo: 'OFERTA', valor: '5' }));
    await tocar();
    expect(mockAbrirModal).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Banner promo' })).toBeInTheDocument();
    pintar(datos([], { tipo: 'OFERTA', valor: '999' }));
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'Banner promo' })[1]); });
    expect(mockAbrirModal).not.toHaveBeenCalled();
  });

  it('«Ver promociones» lleva a la sección Promociones sin elegir una', async () => {
    pintar(datos([oferta({})], { tipo: 'PROMOCIONES' }));
    await tocar();
    expect(screen.getByTestId('categoria-promociones')).toBeInTheDocument();
    expect(mockAbrirModal).not.toHaveBeenCalled();
  });

  it('«Ver promociones» sin promociones cae a la carta sin error', async () => {
    pintar(datos([], { tipo: 'PROMOCIONES' }));
    await tocar();
    expect(mockAbrirModal).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Banner promo' })).toBeInTheDocument();
  });
});

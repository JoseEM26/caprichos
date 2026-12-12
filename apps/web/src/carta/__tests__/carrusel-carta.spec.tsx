import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { VentanaProductoCarta } from '../VentanaProductoCarta';
import { ProductoCarta } from '../tipos';

vi.mock('../CarritoContext', () => ({
  useCarrito: () => ({ abrirModalProducto: vi.fn(), agregarLinea: vi.fn(), cantidadTotal: 0, subtotal: 0, lineas: [], inventario: {} }),
}));

const base = { descripcion: null, grupos: [], noSumaBeneficios: false, disponible: true, agotadoHasta: null, sabores: [] };
const abrir = (p: ProductoCarta) => render(<VentanaProductoCarta producto={p} esBebida={false} onCerrar={() => {}} />);

describe('Carta: carrusel de fotos del producto', () => {
  it('con fotos extra muestra el carrusel: principal primero y luego las extras', () => {
    abrir({
      ...base, id: '1', nombre: 'TERMO', fotoUrl: '/p.jpg', precio: 30, tamanos: [],
      imagenes: [{ id: '1', url: '/rojo.jpg', orden: 0 }, { id: '2', url: '/azul.jpg', orden: 1 }],
    } as unknown as ProductoCarta);
    expect(screen.getByRole('region', { name: 'Fotos de TERMO' })).toBeInTheDocument();
    expect(screen.getByAltText('TERMO, foto 1 de 3')).toHaveAttribute('src', '/p.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByRole('button', { name: 'Ir a la foto 2' })).toHaveAttribute('aria-current', 'true');
  });

  it('sin extras la carta queda como siempre (sin carrusel)', () => {
    abrir({ ...base, id: '1', nombre: 'TERMO', fotoUrl: '/p.jpg', precio: 30, tamanos: [], imagenes: [] } as unknown as ProductoCarta);
    expect(screen.queryByRole('region', { name: /Fotos de/ })).not.toBeInTheDocument();
    expect(screen.getByAltText('TERMO')).toHaveAttribute('src', '/p.jpg');
  });

  it('tocar un tamaño con foto salta a ella, aunque el interruptor de tamaños esté apagado', () => {
    abrir({
      ...base, id: '1', nombre: 'TERMO', fotoUrl: '/p.jpg', precio: 30, mostrarImagenesTamanos: false,
      tamanos: [
        { id: 't1', tamanoValorId: '1', nombre: 'Chico', precio: 30, fotoUrl: '/chico.jpg' },
        { id: 't2', tamanoValorId: '2', nombre: 'Grande', precio: 40, fotoUrl: '/grande.jpg' },
      ],
      imagenes: [{ id: '1', url: '/rojo.jpg', orden: 0 }],
    } as unknown as ProductoCarta);
    expect(screen.getByAltText('TERMO, foto 1 de 4')).toHaveAttribute('src', '/p.jpg');
    fireEvent.click(screen.getByRole('button', { name: /Grande/ }));
    expect(screen.getByRole('button', { name: 'Ir a la foto 4' })).toHaveAttribute('aria-current', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Chico/ }));
    expect(screen.getByRole('button', { name: 'Ir a la foto 3' })).toHaveAttribute('aria-current', 'true');
  });

  it('muestra TODAS las fotos: principal + 5 extras + 3 sabores + 2 tamaños, sin repetir', () => {
    abrir({
      ...base, id: '1', nombre: 'DONAS', fotoUrl: '/p.jpg', precio: 5, controlaStock: true, saboresConStock: true,
      tamanos: [
        { id: 't1', tamanoValorId: '1', nombre: 'Media', precio: 30, unidades: 6, fotoUrl: '/media.jpg' },
        { id: 't2', tamanoValorId: '2', nombre: 'Docena', precio: 50, unidades: 12, fotoUrl: '/docena.jpg' },
      ],
      sabores: ['a', 'b', 'c'].map((x) => ({ id: x, nombre: x, disponible: true, quedan: 50, fotoUrl: `/s-${x}.jpg` })),
      imagenes: [1, 2, 3, 4, 5].map((n) => ({ id: String(n), url: `/e${n}.jpg`, orden: n })),
    } as unknown as ProductoCarta);
    expect(screen.getByAltText('DONAS, foto 1 de 11')).toHaveAttribute('src', '/p.jpg');
    for (let n = 1; n <= 11; n++) expect(screen.getByRole('button', { name: `Ir a la foto ${n}` })).toBeInTheDocument();
  });

  it('al tocar una opción de un grupo (Color) con foto el carrusel salta a ella', () => {
    abrir({
      ...base, id: '1', nombre: 'TERMO', fotoUrl: '/p.jpg', precio: 30, tamanos: [], imagenes: [],
      grupos: [{ id: 'g1', nombre: 'Color', minimo: 1, maximo: 1, obligatorio: true, mostrarImagenes: false, opciones: [
        { id: 'o1', nombre: 'Rojo', precioExtra: 0, disponible: true, fotoUrl: '/rojo.jpg' },
        { id: 'o2', nombre: 'Azul', precioExtra: 0, disponible: true, fotoUrl: '/azul.jpg' },
      ] }],
    } as unknown as ProductoCarta);
    expect(screen.getByRole('button', { name: 'Ir a la foto 1' })).toHaveAttribute('aria-current', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Azul/ }));
    expect(screen.getByAltText('TERMO, foto 3 de 3')).toHaveAttribute('src', '/azul.jpg');
    expect(screen.getByRole('button', { name: 'Ir a la foto 3' })).toHaveAttribute('aria-current', 'true');
  });

  it('al elegir un sabor con foto el carrusel salta a su foto, aunque el interruptor de sabores esté apagado', () => {
    abrir({
      ...base, id: '1', nombre: 'DONAS', fotoUrl: '/p.jpg', precio: 5, mostrarImagenesSabores: false, controlaStock: true, saboresConStock: true,
      tamanos: [],
      sabores: [
        { id: 's1', nombre: 'Fresa', disponible: true, quedan: 5, fotoUrl: '/fresa.jpg' },
        { id: 's2', nombre: 'Oreo', disponible: true, quedan: 5, fotoUrl: '/oreo.jpg' },
      ],
      imagenes: [{ id: '1', url: '/extra.jpg', orden: 0 }],
    } as unknown as ProductoCarta);
    expect(screen.getByRole('button', { name: 'Ir a la foto 1' })).toHaveAttribute('aria-current', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Agregar una de Oreo' }));
    expect(screen.getByRole('button', { name: 'Ir a la foto 4' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByAltText('DONAS, foto 4 de 4')).toHaveAttribute('src', '/oreo.jpg');
  });
});

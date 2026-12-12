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

  it('el tamaño elegido con foto (interruptor encendido) pasa a ser la primera foto y el carrusel salta a ella', () => {
    abrir({
      ...base, id: '1', nombre: 'TERMO', fotoUrl: '/p.jpg', precio: 30, mostrarImagenesTamanos: true,
      tamanos: [
        { id: 't1', tamanoValorId: '1', nombre: 'Chico', precio: 30, fotoUrl: '/chico.jpg' },
        { id: 't2', tamanoValorId: '2', nombre: 'Grande', precio: 40, fotoUrl: '/grande.jpg' },
      ],
      imagenes: [{ id: '1', url: '/rojo.jpg', orden: 0 }],
    } as unknown as ProductoCarta);
    expect(screen.getByAltText(/TERMO, foto 1 de 2/)).toHaveAttribute('src', '/chico.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    fireEvent.click(screen.getByRole('button', { name: /Grande/ }));
    expect(screen.getByAltText('TERMO, foto 1 de 2')).toHaveAttribute('src', '/grande.jpg');
    expect(screen.getByRole('button', { name: 'Ir a la foto 1' })).toHaveAttribute('aria-current', 'true');
  });

  it('al elegir un sabor con foto (interruptor encendido) el carrusel salta a su foto', () => {
    abrir({
      ...base, id: '1', nombre: 'DONAS', fotoUrl: '/p.jpg', precio: 5, mostrarImagenesSabores: true, controlaStock: true, saboresConStock: true,
      tamanos: [],
      sabores: [
        { id: 's1', nombre: 'Fresa', disponible: true, quedan: 5, fotoUrl: '/fresa.jpg' },
        { id: 's2', nombre: 'Oreo', disponible: true, quedan: 5, fotoUrl: '/oreo.jpg' },
      ],
      imagenes: [{ id: '1', url: '/extra.jpg', orden: 0 }],
    } as unknown as ProductoCarta);
    expect(screen.getByRole('button', { name: 'Ir a la foto 1' })).toHaveAttribute('aria-current', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Agregar una de Oreo' }));
    expect(screen.getByRole('button', { name: 'Ir a la foto 3' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByAltText('DONAS, foto 3 de 3')).toHaveAttribute('src', '/oreo.jpg');
  });
});

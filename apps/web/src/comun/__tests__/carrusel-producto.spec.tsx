import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CarruselProducto, fotosDelCarrusel } from '../CarruselProducto';

const fotos = ['/a.jpg', '/b.jpg', '/c.jpg'];

describe('CarruselProducto', () => {
  it('con una sola foto no dibuja controles', () => {
    const { container } = render(<CarruselProducto fotos={['/a.jpg']} nombre="Termo" />);
    expect(container.innerHTML).toBe('');
  });

  it('flechas y puntos cambian de foto, dando la vuelta', () => {
    render(<CarruselProducto fotos={fotos} nombre="Termo" />);
    const region = screen.getByRole('region', { name: 'Fotos de Termo' });
    expect(region).toHaveAttribute('aria-roledescription', 'carrusel');
    const punto = (n: number) => screen.getByRole('button', { name: `Ir a la foto ${n}` });
    expect(punto(1)).toHaveAttribute('aria-current', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(punto(2)).toHaveAttribute('aria-current', 'true');
    fireEvent.click(punto(3));
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(punto(1)).toHaveAttribute('aria-current', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(punto(3)).toHaveAttribute('aria-current', 'true');
  });

  it('teclado ← → y deslizar con el dedo', () => {
    render(<CarruselProducto fotos={fotos} nombre="Termo" />);
    const region = screen.getByRole('region');
    fireEvent.keyDown(region, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'Ir a la foto 2' })).toHaveAttribute('aria-current', 'true');
    fireEvent.keyDown(region, { key: 'ArrowLeft' });
    expect(screen.getByRole('button', { name: 'Ir a la foto 1' })).toHaveAttribute('aria-current', 'true');
    fireEvent.touchStart(region, { touches: [{ clientX: 200 }] });
    fireEvent.touchEnd(region, { changedTouches: [{ clientX: 100 }] });
    expect(screen.getByRole('button', { name: 'Ir a la foto 2' })).toHaveAttribute('aria-current', 'true');
  });

  it('salta a la foto del foco (sabor o tamaño elegido) y las imágenes son perezosas salvo la primera', () => {
    const { rerender } = render(<CarruselProducto fotos={fotos} nombre="Termo" foco="/a.jpg" />);
    rerender(<CarruselProducto fotos={fotos} nombre="Termo" foco="/c.jpg" />);
    expect(screen.getByRole('button', { name: 'Ir a la foto 3' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByAltText('Termo, foto 1 de 3')).toHaveAttribute('loading', 'eager');
    expect(screen.getByAltText('Termo, foto 2 de 3')).toHaveAttribute('loading', 'lazy');
  });

  it('tocar la foto pide ampliarla', () => {
    const ampliar = vi.fn();
    render(<CarruselProducto fotos={fotos} nombre="Termo" alAmpliar={ampliar} />);
    fireEvent.click(screen.getByRole('button', { name: /Ampliar la foto 1 de 3/ }));
    expect(ampliar).toHaveBeenCalledWith('/a.jpg');
  });
});

describe('fotosDelCarrusel', () => {
  it('principal, extras y foto de sabor sin repetir; sin extras queda solo la principal', () => {
    expect(fotosDelCarrusel('/p.jpg', [{ url: '/e1.jpg' }, { url: '/p.jpg' }, { url: null }], '/s.jpg')).toEqual(['/p.jpg', '/e1.jpg', '/s.jpg']);
    expect(fotosDelCarrusel('/p.jpg', undefined, null)).toEqual(['/p.jpg']);
    expect(fotosDelCarrusel('/p.jpg', [{ url: '/e.jpg' }], '/t.jpg', '/s.jpg', undefined, '/t.jpg')).toEqual(['/p.jpg', '/e.jpg', '/t.jpg', '/s.jpg']);
    expect(fotosDelCarrusel(null, [], null)).toEqual([]);
  });
});

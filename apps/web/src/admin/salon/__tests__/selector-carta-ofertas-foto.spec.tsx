import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BarraCategorias, TarjetaProducto } from '../componentes/SelectorCartaTactil';

const prod: any = { id: '1', nombre: 'Frappé Oreo', precio: 14.5, fotoUrl: '/f.jpg', tamanos: [] };

describe('Selector de carta: ofertas y foto', () => {
  it('muestra la categoría Ofertas solo si hay ofertas y la elige', () => {
    const elegir = vi.fn();
    const { rerender } = render(<BarraCategorias categorias={[]} activaId="todas" alElegir={elegir} />);
    expect(screen.queryByText(/Ofertas/)).toBeNull();
    rerender(<BarraCategorias categorias={[]} activaId="todas" alElegir={elegir} ofertas={3} />);
    fireEvent.click(screen.getByText('🔥 Ofertas (3)'));
    expect(elegir).toHaveBeenCalledWith('ofertas');
  });

  it('tocar la foto la abre sin agregar el producto; tocar el resto sí agrega', () => {
    const agregar = vi.fn();
    const verFoto = vi.fn();
    render(<TarjetaProducto producto={prod} conImagenes alElegir={agregar} alVerFoto={verFoto} esOferta />);
    expect(screen.getByText('Oferta')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Ver foto de Frappé Oreo'));
    expect(verFoto).toHaveBeenCalledWith(prod);
    expect(agregar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText(/S\/ 14.50/));
    expect(agregar).toHaveBeenCalledWith(prod);
  });
});

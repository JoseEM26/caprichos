import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { GaleriaProducto } from '../GaleriaProducto';
import { catalogoApi } from '../catalogoApi';

const im = (id: string, orden: number) => ({ id, archivoId: `a${id}`, url: `/archivos/${id}.jpg`, orden });

describe('GaleriaProducto («Más imágenes»)', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('muestra la principal primero y las extras en orden', () => {
    render(<GaleriaProducto productoId="p1" principalUrl="/archivos/p.jpg" inicial={[im('1', 0), im('2', 1)]} puedeEditar />);
    const fotos = screen.getAllByRole('img').map((x) => x.getAttribute('alt'));
    expect(fotos).toEqual(['Imagen principal', 'Imagen extra 1', 'Imagen extra 2']);
    expect(screen.getByText('2 de 10')).toBeInTheDocument();
  });

  it('agregar varias a la vez: sube cada archivo y las guarda en una sola llamada', async () => {
    vi.spyOn(catalogoApi, 'subirFoto').mockResolvedValueOnce({ id: '11', url: '/x' }).mockResolvedValueOnce({ id: '12', url: '/y' });
    const agregar = vi.spyOn(catalogoApi, 'agregarImagenes').mockResolvedValue({ ok: true, imagenes: [im('1', 0), im('2', 1)] });
    render(<GaleriaProducto productoId="p1" principalUrl={null} inicial={[]} puedeEditar />);
    const f = (n: string) => new File(['x'], n, { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Agregar imágenes'), { target: { files: [f('a.png'), f('b.png')] } });
    await waitFor(() => expect(agregar).toHaveBeenCalledWith('p1', ['11', '12']));
    expect(await screen.findByAltText('Imagen extra 2')).toBeInTheDocument();
  });

  it('quitar y mover llaman a la API con el orden nuevo y muestran la lista devuelta', async () => {
    const quitar = vi.spyOn(catalogoApi, 'quitarImagen').mockResolvedValue({ ok: true, imagenes: [im('2', 0)] });
    const ordenar = vi.spyOn(catalogoApi, 'ordenarImagenes').mockResolvedValue({ ok: true, imagenes: [im('2', 0), im('1', 1)] });
    render(<GaleriaProducto productoId="p1" principalUrl={null} inicial={[im('1', 0), im('2', 1)]} puedeEditar />);
    expect(screen.getByRole('button', { name: 'Subir la imagen 1' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Bajar la imagen 1' }));
    await waitFor(() => expect(ordenar).toHaveBeenCalledWith('p1', ['2', '1']));
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar la imagen 2' }));
    await waitFor(() => expect(quitar).toHaveBeenCalledWith('p1', '1'));
    await waitFor(() => expect(screen.queryByAltText('Imagen extra 2')).not.toBeInTheDocument());
  });

  it('con 10 imágenes no deja agregar más; sin permiso no hay botones', () => {
    const diez = Array.from({ length: 10 }, (_, i) => im(String(i + 1), i));
    const { unmount } = render(<GaleriaProducto productoId="p1" principalUrl={null} inicial={diez} puedeEditar />);
    expect(screen.getByLabelText('Agregar imágenes')).toBeDisabled();
    unmount();
    render(<GaleriaProducto productoId="p1" principalUrl={null} inicial={diez.slice(0, 2)} puedeEditar={false} />);
    expect(screen.queryByLabelText('Agregar imágenes')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Quitar la imagen/ })).not.toBeInTheDocument();
  });
});

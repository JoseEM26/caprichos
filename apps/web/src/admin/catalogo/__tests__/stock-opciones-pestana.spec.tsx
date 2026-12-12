import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { EditorOpcionesTamanos } from '../EditorOpcionesTamanos';
import { catalogoApi } from '../catalogoApi';

const grupo = (consumeStock: boolean) => ({
  id: 'g1', nombre: 'Color', obligatorio: true, minimo: 1, maximo: 1, productosCount: 1,
  opciones: [{ id: 'o1', nombre: 'Rojo', precioExtra: 0, activo: true, consumeStock }],
});
const producto = (extra: any = {}): any => ({
  id: 'p1', nombre: 'VACCUM CUP 350ML', precio: 30, tamanos: [], sabores: [], grupos: [{ id: 'g1', nombre: 'Color', opciones: [] }], ...extra,
});

describe('Pestaña «Stock de opciones»', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(catalogoApi, 'listarListas').mockResolvedValue([] as any);
  });

  it('un producto cuyo grupo (Color) no consume stock no la muestra', async () => {
    vi.spyOn(catalogoApi, 'listarGrupos').mockResolvedValue([grupo(false)] as any);
    render(<EditorOpcionesTamanos modo="guardado" producto={producto()} />);
    await screen.findByRole('tab', { name: /Preguntas al cliente/ });
    expect(screen.queryByRole('tab', { name: /Stock de opciones/ })).not.toBeInTheDocument();
  });

  it('aparece si una opción ya consume stock', async () => {
    vi.spyOn(catalogoApi, 'listarGrupos').mockResolvedValue([grupo(true)] as any);
    render(<EditorOpcionesTamanos modo="guardado" producto={producto()} />);
    expect(await screen.findByRole('tab', { name: /Stock de opciones/ })).toBeInTheDocument();
  });

  it('aparece en un combo y con el botón de «Preguntas al cliente» (primer enlace)', async () => {
    vi.spyOn(catalogoApi, 'listarGrupos').mockResolvedValue([grupo(false)] as any);
    const { unmount } = render(<EditorOpcionesTamanos modo="guardado" producto={producto({ esAnfitrionCombo: true })} />);
    expect(await screen.findByRole('tab', { name: /Stock de opciones/ })).toBeInTheDocument();
    unmount();
    render(<EditorOpcionesTamanos modo="guardado" producto={producto()} />);
    fireEvent.click(await screen.findByRole('tab', { name: /Preguntas al cliente/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Enlazar una opción con el stock de otro producto' }));
    expect(screen.getByRole('tab', { name: /Stock de opciones/ })).toBeInTheDocument();
  });

  it('modo borrador nunca la muestra', async () => {
    vi.spyOn(catalogoApi, 'listarGrupos').mockResolvedValue([grupo(true)] as any);
    render(<EditorOpcionesTamanos modo="borrador" valor={{ tamanos: [], grupos: [{ grupoId: 'g1' } as any] }} onChange={() => {}} />);
    await waitFor(() => expect(screen.getByRole('tab', { name: /Preguntas al cliente/ })).toBeInTheDocument());
    expect(screen.queryByRole('tab', { name: /Stock de opciones/ })).not.toBeInTheDocument();
  });
});

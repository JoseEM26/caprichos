import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ListasCategoriasView } from '../ListasCategoriasView';
import { ProductosView } from '../ProductosView';
import * as sesionModulo from '../../../comun/sesion';
import * as cocinaApi from '../../cocina/cocinaApi';
import { catalogoApi } from '../catalogoApi';

const cat = { id: '7', nombre: 'Postres', areaId: '1', areaNombre: 'Cocina', orden: 1, oculta: false, llevaOpciones: false, entraCocina: true };

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(sesionModulo, 'useSesion').mockReturnValue({ usuario: { rol: 'ADMIN' }, tiene: () => true } as any);
  vi.spyOn(catalogoApi, 'listarCategorias').mockResolvedValue([cat]);
  vi.spyOn(catalogoApi, 'listarListas').mockResolvedValue([]);
  vi.spyOn(catalogoApi, 'listarProductos').mockResolvedValue([]);
  vi.spyOn(catalogoApi, 'listarGrupos').mockResolvedValue([]);
  vi.spyOn(cocinaApi, 'listarAreasCocina').mockResolvedValue([
    { id: '1', nombre: 'Cocina' },
    { id: '2', nombre: 'Barra' },
  ]);
});

describe('Listas: «No entra en cocina»', () => {
  it('el interruptor de la fila envía entraCocina=false', async () => {
    const patch = vi.spyOn(catalogoApi, 'actualizarCategoria').mockResolvedValue({ ...cat, entraCocina: false });
    render(<MemoryRouter><ListasCategoriasView /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /No entra en cocina \(solo venta directa\): Postres/ }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith('7', { entraCocina: false }));
    expect(await screen.findByText(/Venta directa/)).toBeInTheDocument();
  });

  it('al editar, con la casilla activa se oculta el área y se envía entraCocina=false', async () => {
    const patch = vi.spyOn(catalogoApi, 'actualizarCategoria').mockResolvedValue({ ...cat, entraCocina: false });
    render(<MemoryRouter><ListasCategoriasView /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Editar nombre de Postres/ }));
    fireEvent.click((await screen.findAllByRole('checkbox', { name: /No entra en cocina/ })).pop()!);
    expect(screen.getAllByText('Se vende directo: no pasa por cocina').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith('7', { nombre: 'Postres', areaId: undefined, entraCocina: false }));
  });
});

describe('Productos: alta rápida de categoría', () => {
  const abrir = async () => {
    render(<MemoryRouter><ProductosView /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /\+ Nuevo producto/i }));
    fireEvent.click(await screen.findByText('+ Nueva categoría'));
  };

  it('muestra el selector de área y envía areaId y entraCocina=true', async () => {
    const crear = vi.spyOn(catalogoApi, 'crearCategoria').mockResolvedValue({ ...cat, id: '9', nombre: 'SALADOS' });
    await abrir();
    const sel = await screen.findByLabelText(/^Área de cocina/);
    await screen.findByRole('option', { name: 'Barra' });
    fireEvent.change(sel, { target: { value: '2' } });
    fireEvent.change(screen.getByPlaceholderText(/Ejemplo: Pizzas/), { target: { value: 'Salados' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear categoría' }));
    await waitFor(() => expect(crear).toHaveBeenCalledWith({ nombre: 'SALADOS', llevaOpciones: true, entraCocina: true, areaId: '2' }));
  });

  it('con «No entra en cocina» oculta el área y no envía areaId', async () => {
    const crear = vi.spyOn(catalogoApi, 'crearCategoria').mockResolvedValue({ ...cat, id: '9', nombre: 'TERMOS', entraCocina: false });
    await abrir();
    fireEvent.click(await screen.findByLabelText(/No entra en cocina \(solo venta directa\)/));
    expect(screen.queryByLabelText(/^Área de cocina/)).toBeNull();
    fireEvent.change(screen.getByPlaceholderText(/Ejemplo: Pizzas/), { target: { value: 'Termos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear categoría' }));
    await waitFor(() => expect(crear).toHaveBeenCalledWith({ nombre: 'TERMOS', llevaOpciones: true, entraCocina: false }));
  });
});

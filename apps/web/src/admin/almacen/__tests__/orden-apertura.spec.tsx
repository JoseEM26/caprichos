import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AperturaDiaView } from '../AperturaDiaView';
import { almacenApi } from '../almacenApi';
import { preferenciasApi } from '../../../comun/usePreferencia';
import { mover, normalizarOrden, ordenarPor } from '../ordenApertura';

const p = (productoId: string, nombre: string, areaNombre: string | null) => ({
  productoId, nombre, areaNombre, saldo: 5, quedaronAyer: 5, producidoHoy: 0, aperturaHoy: true, aperturaCantidad: 5,
});
const PRODUCTOS = [p('d1', 'DONA', 'Cocina'), p('d2', 'EMPANADA', 'Cocina'), p('b1', 'JUGO', 'Barra'), p('g1', 'GALLETA', null)];
const CLAVE = 'almacen.apertura.orden';
const nombres = () => Array.from(document.querySelectorAll('[data-testid="apertura-fila"] .ap-nombre')).map((n) => n.textContent);
const titulos = () => Array.from(document.querySelectorAll('.ap-grupo-titulo th')).map((t) => t.textContent);

async function montar(guardado?: unknown) {
  vi.spyOn(preferenciasApi, 'obtener').mockResolvedValue({ clave: CLAVE, valor: guardado ?? null });
  const guardar = vi.spyOn(preferenciasApi, 'guardar').mockResolvedValue({ clave: CLAVE, valor: null });
  if (guardado) window.localStorage.setItem(`caprichos.${CLAVE}`, JSON.stringify(guardado));
  render(<AperturaDiaView />);
  await screen.findByText('DONA');
  return guardar;
}

describe('lógica de orden', () => {
  it('normaliza basura', () => {
    expect(normalizarOrden(7)).toEqual({ categorias: [], productos: {} });
    expect(normalizarOrden({ categorias: ['a', 3, 'a', ''], productos: { x: ['1', null], y: 'no' } })).toEqual({
      categorias: ['a'], productos: { x: ['1'], y: [] },
    });
  });
  it('lo no listado va al final en su orden y lo inexistente se ignora', () => {
    expect(ordenarPor(['a', 'b', 'c', 'd'], (x) => x, ['c', 'zzz', 'a'])).toEqual(['c', 'a', 'b', 'd']);
    expect(mover(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
    expect(mover(['a', 'b'], 'a', 1)).toEqual(['b', 'a']);
  });
});

describe('Apertura del día: orden personal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    vi.spyOn(almacenApi, 'obtenerApertura').mockResolvedValue({ fecha: '2026-11-05', productos: PRODUCTOS });
  });

  it('sin preferencia: orden de hoy (Sin área al final), sin botones de orden', async () => {
    await montar();
    expect(titulos().map((t) => t!.split(' ')[0])).toEqual(['Cocina', 'Barra', 'Sin']);
    expect(nombres()).toEqual(['DONA', 'EMPANADA', 'JUGO', 'GALLETA']);
    expect(screen.queryByLabelText(/^Subir /)).toBeNull();
  });

  it('aplica el orden guardado; lo nuevo va al final y lo que no existe se ignora', async () => {
    await montar({ categorias: ['Barra', 'Fantasma'], productos: { Cocina: ['d2', 'nope'] } });
    expect(titulos().map((t) => t!.split(' ')[0])).toEqual(['Barra', 'Cocina', 'Sin']);
    expect(nombres()).toEqual(['JUGO', 'EMPANADA', 'DONA', 'GALLETA']);
  });

  it('sube/baja categoría y producto y guarda; Volver al orden original limpia', async () => {
    const guardar = await montar();
    fireEvent.click(screen.getByRole('button', { name: 'Ordenar' }));
    fireEvent.click(screen.getByLabelText('Subir categoría Barra'));
    expect(titulos()[0]).toMatch(/^Barra/);
    expect(guardar).toHaveBeenLastCalledWith(CLAVE, expect.objectContaining({ categorias: ['Barra', 'Cocina', 'Sin área'] }));
    fireEvent.click(screen.getByLabelText('Bajar producto DONA'));
    expect(nombres()).toEqual(['JUGO', 'EMPANADA', 'DONA', 'GALLETA']);
    expect(guardar).toHaveBeenLastCalledWith(CLAVE, expect.objectContaining({ productos: { Cocina: ['d2', 'd1'] } }));
    fireEvent.click(screen.getByRole('button', { name: 'Listo' }));
    expect(screen.queryByLabelText(/^Subir /)).toBeNull();
    expect(nombres()).toEqual(['JUGO', 'EMPANADA', 'DONA', 'GALLETA']);

    fireEvent.click(screen.getByRole('button', { name: 'Ordenar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Volver al orden original' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sí, volver' }));
    expect(guardar).toHaveBeenLastCalledWith(CLAVE, { categorias: [], productos: {} });
    expect(nombres()).toEqual(['DONA', 'EMPANADA', 'JUGO', 'GALLETA']);
  });

  it('el filtro de búsqueda mantiene el orden personal', async () => {
    await montar({ categorias: [], productos: { Cocina: ['d2', 'd1'] } });
    fireEvent.change(screen.getByLabelText('Buscar producto o sabor'), { target: { value: 'a' } });
    expect(nombres()).toEqual(['EMPANADA', 'DONA', 'GALLETA']);
  });
});

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ComandaTarjeta } from '../ComandaTarjeta';
import { RejillaComandas } from '../RejillaComandas';
import type { Comanda } from '../cocinaTipos';

const mk = (id: string, n: number, over: Partial<Comanda> = {}): Comanda => ({
  id,
  pedidoId: id,
  areaId: '1',
  areaNombre: 'Barra',
  ticket: `CP-${id}`,
  codigo: `CP-${id}`,
  canal: 'WEB',
  modalidad: 'RECOGER',
  minutos: 5,
  color: 'VERDE',
  creado_en: new Date().toISOString(),
  lineas: Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}`, nombre: `Producto ${id}-${i}`, cantidad: 2, listas: i === 0 ? 1 : 0, opciones: [], personas: [], nota: null })),
  despejada: false,
  ...over,
});

describe('Tarjeta de cocina del mockup', () => {
  it('con alto fijo, todas miden lo mismo y las líneas largas se desplazan dentro', () => {
    render(
      <>
        <ComandaTarjeta comanda={mk('1', 1)} alto={470} />
        <ComandaTarjeta comanda={mk('2', 12)} alto={470} />
      </>,
    );
    for (const id of ['comanda-CP-1', 'comanda-CP-2']) expect(screen.getByTestId(id).style.height).toBe('470px');
    for (const sc of screen.getAllByTestId('lineas-scroll')) expect(sc.style.overflowY).toBe('auto');
  });

  it('lleva franja de urgencia y barra de progreso con «N de M listas» y porcentaje', () => {
    render(<ComandaTarjeta comanda={mk('3', 2)} alto={470} />);
    expect(screen.getByTestId('barra-urgencia')).toBeInTheDocument();
    const prog = screen.getByTestId('progreso-comanda');
    expect(prog).toHaveAttribute('aria-valuenow', '25');
    expect(prog).toHaveTextContent('1 de 4 listas');
    expect(prog).toHaveTextContent('25%');
  });

  it('la franja pasa a verde cuando el área ya despejó', () => {
    render(<ComandaTarjeta comanda={mk('4', 1, { despejada: true })} alto={470} />);
    expect(screen.getByTestId('barra-urgencia')).toHaveAttribute('data-color', 'LISTA');
  });

  it('la rejilla de filas iguales es una cuadrícula (no columnas masonry)', () => {
    render(
      <RejillaComandas filasIguales>
        <div>a</div>
        <div>b</div>
      </RejillaComandas>,
    );
    const r = screen.getByTestId('rejilla-comandas');
    expect(r.style.display).toBe('grid');
    expect(r.style.gridTemplateColumns).toContain('auto-fill');
  });
});

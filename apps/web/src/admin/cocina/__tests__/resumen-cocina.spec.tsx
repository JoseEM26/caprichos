import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { ResumenCocina } from '../ResumenCocina';
import type { Comanda, LineaComanda } from '../cocinaTipos';

const linea = (nombre: string, cantidad: number, listas = 0): LineaComanda => ({ id: `${nombre}-${cantidad}-${listas}`, nombre, cantidad, listas });

const comanda = (id: string, minutos: number, lineas: LineaComanda[], despejada = false): Comanda =>
  ({ id, pedidoId: `p-${id}`, minutos, lineas, despejada }) as unknown as Comanda;

describe('ResumenCocina', () => {
  it('cuenta «En cocina» con las comandas no despejadas', () => {
    render(
      <ResumenCocina
        comandas={[comanda('1', 5, [linea('Donas', 1)]), comanda('2', 10, [linea('Donas', 1)]), comanda('3', 2, [linea('Café', 1)], true)]}
      />,
    );
    const franja = screen.getByTestId('resumen-cocina');
    const bloque = within(franja).getByText('En cocina').parentElement as HTMLElement;
    expect(within(bloque).getByText('2')).toBeTruthy();
  });

  it('marca atrasadas (minutos ≥ umbral) en rojo cuando hay alguna', () => {
    render(<ResumenCocina comandas={[comanda('1', 34, []), comanda('2', 35, []), comanda('3', 50, [])]} umbralNaranjaMin={35} />);
    const bloque = screen.getByText('Atrasadas').parentElement as HTMLElement;
    const valor = within(bloque).getByText('2');
    expect(valor.style.color).toBe('var(--cp-rust)');
  });

  it('suma «Por preparar» como cantidad − listas, agrupado y de mayor a menor', () => {
    render(
      <ResumenCocina
        comandas={[
          comanda('1', 5, [linea('Media docena de donas', 6, 2), linea('Café', 1)]),
          comanda('2', 8, [linea('Media docena de donas', 6, 0)]),
          comanda('3', 9, [linea('Media docena de donas', 6, 0)], true),
          comanda('4', 1, [{ id: 'x', nombre: '', cantidad: 4, listas: 0 } as LineaComanda]),
        ]}
      />,
    );
    const pp = screen.getByTestId('por-preparar');
    const chips = within(pp).getAllByText(/×/).map((el) => el.textContent);
    expect(chips).toEqual(['10× Media docena de donas', '1× Café']);
  });
});

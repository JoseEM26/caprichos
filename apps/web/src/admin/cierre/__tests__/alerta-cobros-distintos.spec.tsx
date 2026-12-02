import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { AlertaCobrosDistintos } from '../AlertaCobrosDistintos';

describe('AlertaCobrosDistintos', () => {
  afterEach(cleanup);

  it('sin alertas no pinta nada', () => {
    const a = render(<AlertaCobrosDistintos alertas={[]} />);
    expect(a.container.innerHTML).toBe('');
    cleanup();
    const b = render(<AlertaCobrosDistintos />);
    expect(b.container.innerHTML).toBe('');
  });

  it('con alertas muestra el panel, la fila y la ayuda', () => {
    render(
      <AlertaCobrosDistintos
        alertas={[
          {
            codigo: 'CP-W1767',
            cobradoComo: [{ medio: 'YAPE', monto: 7.5 }, { medio: 'EFECTIVO', monto: 7 }],
            pedidoDice: [{ medio: 'EFECTIVO', monto: 14.5 }],
            pagaCon: 50,
            queRevisar: 'Los medios del cobro no son los del pedido',
          },
        ]}
      />,
    );
    expect(screen.getByText('Cobros que no coinciden con el pedido (1)')).toBeTruthy();
    expect(screen.getByText('CP-W1767')).toBeTruthy();
    expect(screen.getByText(/S\/ 7\.50/)).toBeTruthy();
    expect(screen.getByText(/paga con S\/ 50\.00/)).toBeTruthy();
    expect(screen.getByText(/El cierre cuenta lo cobrado/)).toBeTruthy();
  });
});

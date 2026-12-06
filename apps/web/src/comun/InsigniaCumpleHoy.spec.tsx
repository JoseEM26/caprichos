import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FranjaCumpleHoy, InsigniaCumpleHoy } from './InsigniaCumpleHoy';

describe('marcas de cumpleaños', () => {
  it('hoy: insignia «Cumple hoy» y franja con la cortesía', () => {
    render(<><InsigniaCumpleHoy visible id="a" /><FranjaCumpleHoy visible id="a" /></>);
    expect(screen.getByTestId('cumple-a')).toHaveTextContent('Cumple hoy');
    expect(screen.getByTestId('franja-cumple-a')).toHaveTextContent('frappe 16 oz + 1 dona o galleta');
  });
  it('en 1 y 3 días: insignia sin franja', () => {
    render(<><InsigniaCumpleHoy enDias={1} id="m" /><InsigniaCumpleHoy enDias={3} id="t" /><FranjaCumpleHoy id="m" /></>);
    expect(screen.getByTestId('cumple-m')).toHaveTextContent('Cumple mañana');
    expect(screen.getByTestId('cumple-t')).toHaveTextContent('Cumple en 3 días');
    expect(screen.queryByTestId('franja-cumple-m')).toBeNull();
  });
  it('sin dato no pinta nada', () => {
    const { container } = render(<InsigniaCumpleHoy />);
    expect(container).toBeEmptyDOMElement();
  });
});

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { InsigniaCumpleHoy } from '../InsigniaCumpleHoy';

describe('InsigniaCumpleHoy', () => {
  it('no pinta nada si no es visible', () => {
    const { container } = render(<InsigniaCumpleHoy visible={false} id="1" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('sin visible tampoco pinta nada', () => {
    const { container } = render(<InsigniaCumpleHoy />);
    expect(container).toBeEmptyDOMElement();
  });

  it('muestra el texto «Cumple hoy» (no solo color) y el id de prueba', () => {
    render(<InsigniaCumpleHoy visible id="chat-7" />);
    const marca = screen.getByTestId('cumple-chat-7');
    expect(marca).toHaveTextContent('Cumple hoy');
    expect(marca.textContent).toContain('🎂');
  });
});

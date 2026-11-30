import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ModalRegalo } from '../ModalRegalo';

describe('ModalRegalo: abrir tras estar cerrado', () => {
  it('no rompe el orden de hooks al pasar de cerrado a abierto (al pulsar Editar)', () => {
    const props = { onCerrar: vi.fn(), onGuardar: vi.fn(), productosDisponibles: [], categorias: [] };
    const { rerender } = render(<ModalRegalo {...props} abierto={false} />);
    expect(() => rerender(<ModalRegalo {...props} abierto ofertaAEditar={{ id: '1', nombre: 'Promo', tipo: 'REGALO', regaloTamanoValorId: '2' } as any} />)).not.toThrow();
  });
});

describe('ModalRegalo: presentaciones del regalo', () => {
  it('solo ofrece los tamaños de los productos que se regalan', () => {
    const productos = [
      { id: '1', nombre: 'Frappé', categoriaId: 'c1', tamanos: [{ id: 'a', nombre: 'Regular 12 oz', valorId: 'v1' }, { id: 'b', nombre: 'Grande 16 oz', valorId: 'v2' }] },
      { id: '2', nombre: 'Harina', categoriaId: 'c2', tamanos: [{ id: 'c', nombre: '8 kilos', valorId: 'v9' }] },
    ];
    const props = { onCerrar: vi.fn(), onGuardar: vi.fn(), productosDisponibles: productos, categorias: [] };
    const { getByRole, getByLabelText, queryByText } = render(
      <ModalRegalo {...props} abierto ofertaAEditar={{ id: '1', nombre: 'P', tipo: 'REGALO', regaloProductoIds: ['1'], regaloProductos: [{ id: '1', nombre: 'Frappé' }] } as any} />,
    );
    fireEvent.click(getByRole('tab', { name: /Qué regalan/ }));
    fireEvent.click(getByLabelText(/Una presentación fija/));
    expect(getByRole('option', { name: 'Grande 16 oz' })).toBeTruthy();
    expect(queryByText('8 kilos')).toBeNull();
  });
});

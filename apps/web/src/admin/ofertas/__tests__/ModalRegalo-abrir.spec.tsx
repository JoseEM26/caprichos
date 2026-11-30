import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ModalRegalo } from '../ModalRegalo';

describe('ModalRegalo: abrir tras estar cerrado', () => {
  it('no rompe el orden de hooks al pasar de cerrado a abierto (al pulsar Editar)', () => {
    const props = { onCerrar: vi.fn(), onGuardar: vi.fn(), productosDisponibles: [], categorias: [] };
    const { rerender } = render(<ModalRegalo {...props} abierto={false} />);
    expect(() => rerender(<ModalRegalo {...props} abierto ofertaAEditar={{ id: '1', nombre: 'Promo', tipo: 'REGALO', regaloTamanoValorId: '2' } as any} />)).not.toThrow();
  });
});

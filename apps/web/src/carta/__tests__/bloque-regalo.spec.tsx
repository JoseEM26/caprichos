import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { BloqueRegalo } from '../BloqueRegalo';
import type { OfertaItem } from '../../admin/ofertas/ofertasApi';

describe('BloqueRegalo con muchos productos (regalo por categoría)', () => {
  const muchos = Array.from({ length: 30 }, (_, i) => ({ id: String(i + 1), nombre: `Producto ${String(i + 1).padStart(2, '0')}` }));
  const oferta = { id: 'r1', tipo: 'REGALO', nombre: 'Regalo por compra', activo: true, creadoEn: '' } as unknown as OfertaItem;

  it('muestra todos los productos en una lista con alto máximo y desplazamiento', () => {
    render(<BloqueRegalo regalo={{ oferta, productos: muchos }} elegidoId={null} onElegir={vi.fn()} />);
    expect(screen.getAllByRole('radio')).toHaveLength(30);
    const lista = screen.getAllByRole('radio')[0].closest('label')!.parentElement as HTMLElement;
    expect(lista.style.maxHeight).toBe('240px');
    expect(lista.style.overflowY).toBe('auto');
  });

  it('por defecto va marcado el primero y elegir avisa al padre', () => {
    const onElegir = vi.fn();
    render(<BloqueRegalo regalo={{ oferta, productos: muchos }} elegidoId={null} onElegir={onElegir} />);
    expect((screen.getByLabelText('Producto 01') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByLabelText('Producto 07'));
    expect(onElegir).toHaveBeenCalledWith('7');
  });
});

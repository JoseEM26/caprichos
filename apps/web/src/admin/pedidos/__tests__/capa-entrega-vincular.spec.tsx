import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('../SeccionUbicacionPedido', () => ({ SeccionUbicacionPedido: () => null }));
vi.mock('../SeccionComprobantesPedido', () => ({ SeccionComprobantesPedido: () => null }));
vi.mock('../../mensajes/BotonAbrirChatCliente', () => ({ BotonAbrirChatCliente: () => null }));
vi.mock('../../../comun/mapa/MapaUbicacion', () => ({ MapaUbicacion: () => null }));

import { CapaEntrega } from '../CapaEntrega';

const base: any = { id: 1, codigo: 'CP-W001', estado: 'ENTREGADO', canal: 'CAJA', modalidad: 'MESA', cliente_nombre: 'Yampaul', cliente_telefono: '975578953', historial: [], eventos: [] };
const props = { esDelivery: false, esMesa: false, puedeCorregirCliente: true, alCorregirCliente: vi.fn(), alUbicar: vi.fn(), alActualizar: vi.fn() };

describe('Cliente y entrega: Vincular al cliente', () => {
  it('aparece junto a Corregir datos si el pedido no tiene cliente ligado y abre el formulario', () => {
    render(<CapaEntrega pedido={{ ...base, puntos: { estado: 'NO_SUMA', motivo: 'INVITADO', texto: 'x' } }} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vincular al cliente' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
  it('no aparece si el pedido ya está ligado o sin permiso', () => {
    const { rerender } = render(<CapaEntrega pedido={{ ...base, puntos: { estado: 'SUMADO', texto: 'x' } }} {...props} />);
    expect(screen.queryByRole('button', { name: 'Vincular al cliente' })).toBeNull();
    rerender(<CapaEntrega pedido={{ ...base, puntos: { estado: 'NO_SUMA', motivo: 'INVITADO', texto: 'x' } }} {...props} puedeCorregirCliente={false} />);
    expect(screen.queryByRole('button', { name: 'Vincular al cliente' })).toBeNull();
  });
});

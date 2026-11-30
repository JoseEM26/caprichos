import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { DespachoView } from '../DespachoView';
import type { PedidoDespacho } from '../cocinaTipos';
import * as cocinaApi from '../cocinaApi';
import * as socketModulo from '../../../comun/socket';

vi.mock('../audioAlerta', () => ({
  reproducirCampanaCocina: vi.fn(),
  estaSilenciado: vi.fn().mockReturnValue(false),
  setSilenciado: vi.fn(),
}));

const pedido = (over: Partial<PedidoDespacho> & { numeroDia?: number | null } = {}): PedidoDespacho => ({
  pedidoId: '1',
  codigo: 'CP-001',
  modalidad: 'LLEVAR',
  cliente: 'Ana',
  mesa: null,
  nota: null,
  creado_en: new Date(Date.now() - 5 * 60000).toISOString(),
  minutos: 5,
  direccion: null,
  referencia: null,
  telefono: null,
  areas: [{ areaId: '1', areaNombre: 'Cocina', listo: true, lineas: [{ id: 'a', nombre: 'Waffle', cantidad: 1, opciones: [], personas: [], nota: null }] as any }],
  completo: true,
  estado: 'LISTO',
  despachado: false,
  atendido: false,
  atendido_en: null,
  atendido_por: null,
  ...over,
});

describe('cabecera de pedido en Despacho', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(socketModulo, 'useEventos').mockImplementation((() => {}) as any);
    vi.spyOn(socketModulo, 'useTiempoReal').mockImplementation((() => {}) as any);
  });

  it('cada pedido muestra «#N», el nombre del cliente y el ícono de modalidad con aria-label', async () => {
    vi.spyOn(cocinaApi, 'listarDespacho').mockResolvedValue({
      ahoraServidor: new Date().toISOString(),
      umbrales: { naranjaMin: 35, rojoMin: 50 },
      pedidos: [
        pedido({ pedidoId: '1', codigo: 'CP-001', numeroDia: 7, modalidad: 'LLEVAR', cliente: 'Ana' }),
        pedido({ pedidoId: '2', codigo: 'CP-002', numeroDia: 8, modalidad: 'DELIVERY', cliente: 'Luis' }),
      ],
    } as any);
    render(<DespachoView />);

    const t1 = await screen.findByTestId('pedido-despacho-1');
    expect(within(t1).getByTestId('correlativo')).toHaveTextContent('#7');
    expect(within(t1).getByTestId('comanda-cliente')).toHaveTextContent('Ana');
    expect(within(t1).getByTestId('cabecera-modalidad')).toHaveAttribute('aria-label', 'Para llevar');

    const t2 = screen.getByTestId('pedido-despacho-2');
    expect(within(t2).getByTestId('correlativo')).toHaveTextContent('#8');
    expect(within(t2).getByTestId('comanda-cliente')).toHaveTextContent('Luis');
    expect(within(t2).getByTestId('cabecera-modalidad')).toHaveAttribute('aria-label', 'Delivery');
  });

  it('todas las tarjetas miden lo mismo (alto fijo) aunque un pedido tenga muchas líneas, y las áreas se desplazan dentro', async () => {
    const muchas = Array.from({ length: 10 }, (_, i) => ({ id: `l${i}`, nombre: `Producto ${i}`, cantidad: 1, opciones: [], personas: [], nota: null }));
    vi.spyOn(cocinaApi, 'listarDespacho').mockResolvedValue({
      ahoraServidor: new Date().toISOString(),
      umbrales: { naranjaMin: 35, rojoMin: 50 },
      pedidos: [
        pedido({ pedidoId: '1', codigo: 'CP-001', numeroDia: 1 }),
        pedido({ pedidoId: '2', codigo: 'CP-002', numeroDia: 2, areas: [{ areaId: '1', areaNombre: 'Cocina', listo: true, lineas: muchas as any }] }),
      ],
    } as any);
    render(<DespachoView />);
    const t1 = await screen.findByTestId('pedido-despacho-1');
    const t2 = screen.getByTestId('pedido-despacho-2');
    expect(t1.style.height).toBe('680px');
    expect(t2.style.height).toBe('680px');
    expect(within(t2).getByTestId('areas-2').style.overflowY).toBe('auto');
  });
});

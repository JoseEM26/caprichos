import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { ComandaTarjeta } from '../ComandaTarjeta';
import { DespachoView } from '../DespachoView';
import type { Comanda, PedidoDespacho } from '../cocinaTipos';
import * as cocinaApi from '../cocinaApi';
import * as socketModulo from '../../../comun/socket';

const linea = (id: string, nombre: string, extra: any = {}) => ({ id, nombre, cantidad: 1, opciones: [], personas: [], nota: null, ...extra });

const comanda = (lineas: any[]): Comanda => ({
  id: '1-1', pedidoId: '1', areaId: '1', areaNombre: 'Cocina', ticket: 'CP-1', codigo: 'CP-1', canal: 'CAJA', modalidad: 'RECOGER',
  minutos: 3, color: 'VERDE', creado_en: new Date().toISOString(), lineas, despejada: false,
} as Comanda);

describe('Regalo en cocina', () => {
  it('la línea de regalo lleva la insignia 🎁 REGALO con su vaso y tamaño; la normal, no', () => {
    const lineas = [
      linea('r', 'Café', { esRegalo: true, tamano: 'Pequeño', personas: ['Luis'], nota: 'sin azúcar' }),
      linea('n', 'Dona'),
    ];
    render(<ComandaTarjeta comanda={comanda(lineas)} onDespejar={() => {}} />);
    const r = screen.getByTestId('linea-r');
    expect(within(r).getByTestId('insignia-regalo')).toHaveTextContent('REGALO');
    expect(within(r).getByText('Pequeño')).toBeInTheDocument();
    expect(within(r).getByTestId('linea-personas')).toHaveTextContent('Luis');
    expect(within(r).getByTestId('linea-nota')).toHaveTextContent('sin azúcar');
    expect(within(screen.getByTestId('linea-n')).queryByTestId('insignia-regalo')).toBeNull();
  });
});

describe('Regalo en despacho', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(socketModulo, 'useEventos').mockImplementation((() => {}) as any);
    vi.spyOn(socketModulo, 'useTiempoReal').mockImplementation((() => {}) as any);
  });

  it('la línea de regalo se ve con su insignia en el despacho', async () => {
    const pedido: PedidoDespacho = {
      pedidoId: '1', codigo: 'CP-001', modalidad: 'RECOGER', cliente: 'Ana', mesa: null, nota: null,
      creado_en: new Date().toISOString(), minutos: 5, direccion: null, referencia: null, telefono: null,
      areas: [{ areaId: '1', areaNombre: 'Cocina', listo: true, lineas: [linea('r', 'Café', { esRegalo: true })] }],
      completo: true, estado: 'LISTO', despachado: false, atendido: false, atendido_en: null, atendido_por: null,
    } as PedidoDespacho;
    vi.spyOn(cocinaApi, 'listarDespacho').mockResolvedValue({ ahoraServidor: new Date().toISOString(), umbrales: { naranjaMin: 35, rojoMin: 50 }, pedidos: [pedido] } as any);
    render(<DespachoView />);
    const tarjeta = await screen.findByTestId('pedido-despacho-1');
    expect(within(tarjeta).getByTestId('insignia-regalo')).toHaveTextContent('REGALO');
  });
});

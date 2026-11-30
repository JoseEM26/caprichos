import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PedidosAdminView } from '../PedidosAdminView';
import { pedidosApi, type Pedido } from '../pedidosApi';
import * as sesionModulo from '../../../comun/sesion';
import * as socketModulo from '../../../comun/socket';
import { impresionApi } from '../../impresion/impresionApi';

vi.mock('../audioAlerta', () => ({ reproducirCampana: vi.fn() }));
vi.mock('../../creditos/creditosApi', () => ({ listarPersonalActivo: vi.fn().mockResolvedValue([]), registrarConsumoCredito: vi.fn() }));
vi.mock('../../vouchers/vouchersApi', () => ({ vouchersApi: { listarVouchers: vi.fn().mockResolvedValue([]) } }));

const ahora = new Date().toISOString();
const ped = (n: number) =>
  ({
    id: String(n), codigo: `CP-${String(n).padStart(3, '0')}`, canal: 'CAJA', modalidad: 'LLEVAR', estado: 'PREPARANDO',
    pago_estado: 'PAGADO', total: 20, subtotal: 20, descuento: 0, cliente_nombre: `Cliente ${n}`, creado_en: ahora,
    lineas: [{ id: `l${n}`, nombre: 'Café', cantidad: 1, precio_unit: 20, subtotal: 20 }],
  }) as unknown as Pedido;

function montar(items: Pedido[]) {
  vi.spyOn(sesionModulo, 'useSesion').mockReturnValue({
    usuario: { partyId: '1', nombres: 'Admin', rol: 'ADMIN' }, permisos: [], debeCambiar: false, cargando: false, autenticado: true, tiene: vi.fn(() => true),
  } as any);
  vi.spyOn(socketModulo, 'useEventos').mockImplementation((() => {}) as any);
  vi.spyOn(pedidosApi, 'obtenerCajaActual').mockResolvedValue({ abierta: true } as any);
  vi.spyOn(pedidosApi, 'listarNoEntregados').mockResolvedValue({ reprogramar: [], cancelados: [], total: 0 } as any);
  vi.spyOn(pedidosApi, 'listar').mockImplementation(async (f: any) =>
    f?.pendientes ? ({ total: 0, pagina: 1, limite: 1, items: [] } as any) : ({ total: items.length, pagina: 1, limite: 100, items } as any));
  vi.spyOn(impresionApi, 'obtenerEstado').mockRejectedValue(new Error('sin consulta'));
  return render(<MemoryRouter><PedidosAdminView /></MemoryRouter>);
}

beforeEach(() => {
  window.localStorage.clear();
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1920 });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('Control de vista de tarjetas en Pedidos y caja', () => {
  it('en vista Tarjetas aparece el control; al elegir 3 la cuadrícula lleva vt-fija', async () => {
    montar(Array.from({ length: 12 }, (_, i) => ped(i + 1)));
    const control = await screen.findByTestId('control-vista');
    const porFila = within(control).getByRole('group', { name: 'Tarjetas por fila' });
    fireEvent.click(within(porFila).getByRole('button', { name: '3' }));
    const grid = document.querySelector('.cj2-cuadricula') as HTMLElement;
    expect(grid).toHaveClass('vt-fija');
    expect(grid.style.getPropertyValue('--cj2-cols')).toBe('3');
    expect(grid.style.getPropertyValue('--vt-cols')).toBe('3');
  });

  it('en vista Tabla el control no aparece', async () => {
    montar(Array.from({ length: 3 }, (_, i) => ped(i + 1)));
    await screen.findByTestId('control-vista');
    fireEvent.click(screen.getByRole('button', { name: 'Tabla' }));
    expect(screen.queryByTestId('control-vista')).toBeNull();
  });
});

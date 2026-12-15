import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
let permisos: string[] = [];
vi.mock('../../../comun/sesion', () => ({ useSesion: () => ({ tiene: (p: string) => permisos.includes(p), usuario: { rol: 'CAJERO' } }) }));
vi.mock('../SeccionVouchersPedido', () => ({ SeccionVouchersPedido: () => <div /> }));
vi.mock('../../salon/componentes/clienteCuenta', () => ({ buscarCuentaPorTelefono: vi.fn().mockResolvedValue(null) }));
vi.mock('../../mensajes/mensajesApi', () => ({ listarConversaciones: vi.fn().mockResolvedValue({ chats: [] }) }));

import { DetalleVentaModal } from '../DetalleVentaModal';
import { pedidosApi } from '../pedidosApi';
import { lineaTiempoApi } from '../lineaTiempoApi';

const invitado: any = {
  id: '7', codigo: 'P-0007', canal: 'CAJA', modalidad: 'MESA', estado: 'ENTREGADO', cliente_nombre: 'Ana', cliente_telefono: '975578953',
  pago_estado: 'PAGADO', subtotal: 40, descuento: 0, total: 40, lineas: [],
  puntos: { estado: 'NO_SUMA', motivo: 'INVITADO', texto: 'Escribe tu celular al pedir para sumar puntos' },
};

const abrirCliente = async () => {
  render(<DetalleVentaModal pedidoId="7" alCerrar={vi.fn()} />);
  await screen.findByText('P-0007');
  fireEvent.click(screen.getByRole('tab', { name: 'Cliente' }));
};

describe('Vincular al cliente', () => {
  beforeEach(() => {
    permisos = ['pedidos/corregir_cliente'];
    vi.spyOn(pedidosApi, 'obtenerPorId').mockResolvedValue(invitado);
    vi.spyOn(lineaTiempoApi, 'obtener').mockResolvedValue({ etapas: [] } as any);
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('aparece solo con permiso, sin cliente ligado y pedido no anulado', async () => {
    await abrirCliente();
    expect(screen.getByRole('button', { name: 'Vincular al cliente' })).toBeTruthy();
    cleanup();
    permisos = [];
    await abrirCliente();
    expect(screen.queryByRole('button', { name: 'Vincular al cliente' })).toBeNull();
    cleanup();
    permisos = ['pedidos/corregir_cliente'];
    vi.mocked(pedidosApi.obtenerPorId).mockResolvedValue({ ...invitado, estado: 'ANULADO', puntos: { estado: 'NO_SUMA', motivo: 'ANULADO', texto: 'x' } });
    await abrirCliente();
    expect(screen.queryByRole('button', { name: 'Vincular al cliente' })).toBeNull();
  });

  it('no aparece si el pedido ya tiene cliente', async () => {
    vi.mocked(pedidosApi.obtenerPorId).mockResolvedValue({ ...invitado, puntos: { estado: 'SUMADO', puntos: 2, texto: 'Sumó 2.00 puntos' } });
    await abrirCliente();
    expect(screen.queryByRole('button', { name: 'Vincular al cliente' })).toBeNull();
  });

  it('valida el celular, confirma, llama a la API y refresca el detalle', async () => {
    const vincular = vi.spyOn(pedidosApi, 'vincularCliente').mockResolvedValue({ clientePartyId: '754', puntos: { estado: 'SUMADO', puntos: 2, texto: 'Sumó 2.00 puntos' } });
    await abrirCliente();
    fireEvent.click(screen.getByRole('button', { name: 'Vincular al cliente' }));
    const confirmar = screen.getByRole('button', { name: 'Confirmar' }) as HTMLButtonElement;
    expect(confirmar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Celular del cliente'), { target: { value: '12345' } });
    expect(confirmar.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Celular del cliente'), { target: { value: '975578953' } });
    expect(confirmar.disabled).toBe(false);
    const antes = vi.mocked(pedidosApi.obtenerPorId).mock.calls.length;
    fireEvent.click(confirmar);
    await waitFor(() => expect(vincular).toHaveBeenCalledWith('7', '975578953'));
    await waitFor(() => expect(vi.mocked(pedidosApi.obtenerPorId).mock.calls.length).toBeGreaterThan(antes));
  });

  it('muestra el error del servidor y deja reintentar', async () => {
    vi.spyOn(pedidosApi, 'vincularCliente').mockRejectedValue(new Error('No hay una cuenta de cliente con ese celular'));
    await abrirCliente();
    fireEvent.click(screen.getByRole('button', { name: 'Vincular al cliente' }));
    fireEvent.change(screen.getByLabelText('Celular del cliente'), { target: { value: '975578953' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('No hay una cuenta de cliente con ese celular')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Confirmar' }) as HTMLButtonElement).disabled).toBe(false);
  });
});

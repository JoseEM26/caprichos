import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as soporte from '../../../mascota/soporteWebGL';
import { salonEjemplo } from './datosEjemplo';
import type { MesaVivo } from '../salonVivoApi';

const obtener = vi.fn();
const fijar = vi.fn();
let camaraRemota: string | null = null;
vi.mock('../salonVivoApi', () => ({ salonVivoApi: { obtener: (...a: unknown[]) => obtener(...a), fijarCamaraRemota: (...a: unknown[]) => fijar(...a) } }));
vi.mock('../../../comun/socket', () => ({ useTiempoReal: vi.fn(), useEventos: vi.fn() }));
vi.mock('../useSalonVivo', async () => {
  const { useState } = await import('react');
  return { useSalonVivo: () => { const [d] = useState(() => salonEjemplo()); return { datos: { ...d, camaraRemota }, error: null, cargando: false, bitacora: [], recargar: vi.fn(), camaraRemota }; } };
});

const motor = { actualizar: vi.fn(), camara: vi.fn(), centrar: vi.fn(), tema: vi.fn(), hora: vi.fn(() => 'Noche'), sonido: vi.fn(() => true), voz: vi.fn(), saludar: vi.fn(), bailar: vi.fn(), destruir: vi.fn() };
vi.mock('../Escena3D', () => ({
  default: ({ onMotor, alTocarMesa }: any) => {
    setTimeout(() => onMotor(motor), 0);
    return <button data-testid="toca-mesa" onClick={() => alTocarMesa('1')} />;
  },
}));

import { SalonVivoView } from '../SalonVivoView';
import { PanelMesa } from '../PanelMesa';

const mesaConLineas = (): MesaVivo => ({
  ...salonEjemplo().mesas[0],
  pedido: {
    codigo: 'CP-W901', personas: 2, minutos: 7, areasPendientes: ['Bebidas'],
    lineas: [
      { nombre: 'Frappé de moka', cantidad: 2, tipo: 'FRAPPE', area: 'Bebidas', tamano: 'Grande', opciones: ['Leche de almendra'], para: ['Lucía'], listas: 1, despachadas: 0 },
      { nombre: 'Dona glaseada', cantidad: 1, tipo: 'DONA', area: 'Postres', tamano: null, opciones: [], para: [], listas: 1, despachadas: 1 },
    ],
  },
});

describe('PanelMesa', () => {
  it('muestra mesa, estado, personas, minutos, código y las líneas con su avance', () => {
    render(<PanelMesa mesa={mesaConLineas()} onCerrar={vi.fn()} />);
    const d = screen.getByRole('dialog', { name: 'Pedido de Mesa 1' });
    expect(d).toHaveTextContent('Esperando su pedido');
    expect(d).toHaveTextContent('2 personas');
    expect(d).toHaveTextContent('7 min');
    expect(d).toHaveTextContent('CP-W901');
    expect(d).toHaveTextContent('2 × Frappé de moka');
    expect(d).toHaveTextContent('Grande');
    expect(d).toHaveTextContent('Leche de almendra');
    expect(d).toHaveTextContent('Para: Lucía');
    expect(d).toHaveTextContent('🥤');
    expect(d).toHaveTextContent('🍩');
    expect(screen.getByRole('img', { name: '1 de 2 listas, 0 entregadas' })).toBeTruthy();
    expect(d).toHaveTextContent('Áreas pendientes: Bebidas');
  });

  it('se cierra con la X, con Esc y al tocar fuera', () => {
    const cerrar = vi.fn();
    render(<PanelMesa mesa={mesaConLineas()} onCerrar={cerrar} />);
    fireEvent.click(screen.getByRole('button', { name: /Cerrar/ }));
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.pointerDown(document.body);
    expect(cerrar).toHaveBeenCalledTimes(3);
  });
});

describe('SalonVivoView: mesa y cámara de la TV', () => {
  beforeEach(() => {
    camaraRemota = null; fijar.mockReset(); Object.values(motor).forEach((f) => (f as any).mockClear?.());
    vi.spyOn(soporte, 'tieneSoporteWebGL').mockReturnValue(true);
    vi.spyOn(soporte, 'prefiereMovimientoReducido').mockReturnValue(false);
  });
  afterEach(() => vi.restoreAllMocks());

  it('tocar una mesa en el 3D abre su panel y Esc lo cierra', async () => {
    render(<SalonVivoView />);
    fireEvent.click(await screen.findByTestId('toca-mesa'));
    expect(screen.getByRole('dialog', { name: 'Pedido de Mesa 1' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('tocar una tarjeta de pedido de mesa abre el panel de esa mesa', async () => {
    render(<SalonVivoView />);
    await screen.findByTestId('toca-mesa');
    fireEvent.click(screen.getAllByText('Mesa 1')[0].closest('li')!);
    expect(screen.getByRole('dialog', { name: 'Pedido de Mesa 1' })).toBeTruthy();
  });

  it('el selector «Cámara de la TV» llama a la API (null = automática) y confirma o avisa el error', async () => {
    fijar.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('Sin permiso para la TV'));
    render(<SalonVivoView />);
    const sel = await screen.findByLabelText('Cámara de la TV');
    fireEvent.change(sel, { target: { value: 'cocina' } });
    await waitFor(() => expect(fijar).toHaveBeenCalledWith('cocina'));
    expect(await screen.findByText(/la TV cambió de cámara/)).toBeTruthy();
    fireEvent.change(sel, { target: { value: 'auto' } });
    await waitFor(() => expect(fijar).toHaveBeenLastCalledWith(null));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin permiso para la TV');
  });

  it('las teclas 1 a 4 cambian de cámara en el panel', async () => {
    render(<SalonVivoView />);
    await screen.findByTestId('toca-mesa');
    await waitFor(() => expect(motor.hora).toHaveBeenCalled());
    fireEvent.keyDown(document, { key: '2' });
    expect(motor.camara).toHaveBeenLastCalledWith('cocina');
    fireEvent.keyDown(document, { key: '4' });
    expect(motor.camara).toHaveBeenLastCalledWith('capri');
  });

  it('en la TV: no hay selector ni atajos y se aplica la cámara remota de los datos', async () => {
    camaraRemota = 'salon';
    render(<SalonVivoView tv />);
    await screen.findByTestId('toca-mesa');
    expect(screen.queryByLabelText('Cámara de la TV')).toBeNull();
    await waitFor(() => expect(motor.camara).toHaveBeenLastCalledWith('salon'));
    fireEvent.keyDown(document, { key: '2' });
    expect(motor.camara).toHaveBeenLastCalledWith('salon');
  });
});

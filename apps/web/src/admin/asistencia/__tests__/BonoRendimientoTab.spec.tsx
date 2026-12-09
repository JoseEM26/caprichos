import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BonoRendimientoTab } from '../BonoRendimientoTab';
import * as api from '../bonoApi';

vi.mock('../bonoApi', async (orig) => ({
  ...(await orig<typeof import('../bonoApi')>()),
  listarEscalas: vi.fn(),
  crearEscala: vi.fn(),
  editarEscala: vi.fn(),
  diasDelBono: vi.fn(),
  forzarDiaBono: vi.fn(),
  estadoBono: vi.fn(),
  cambiarBono: vi.fn(),
}));

const lv = { id: 1, nombre: 'Lunes a viernes', diasSemana: [1, 2, 3, 4, 5], fechas: [], activo: true, niveles: [{ orden: 1, nombre: 'Gold', ventaMinima: 2000, bono: 60 }, { orden: 2, nombre: 'Platinum', ventaMinima: 2500, bono: 120 }, { orden: 3, nombre: 'Diamond', ventaMinima: 3000, bono: 200 }] };

describe('BonoRendimientoTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.estadoBono).mockResolvedValue({ modo: 'PRENDIDO', activo: true, desde: '2026-12-01' });
    vi.mocked(api.diasDelBono).mockResolvedValue([{ fecha: '2026-12-06', estado: 'PENDIENTE_CIERRE', escala: 'Sábado', nivel: 'Gold', venta: 2300, bono: 60, motivo: null }]);
  });

  it('sin escalas ofrece cargar las sugeridas (3 escalas)', async () => {
    vi.mocked(api.listarEscalas).mockResolvedValue([]);
    vi.mocked(api.crearEscala).mockResolvedValue(lv as any);
    render(<BonoRendimientoTab onError={vi.fn()} onOk={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cargar escalas sugeridas' }));
    await waitFor(() => expect(api.crearEscala).toHaveBeenCalledTimes(3));
  });

  it('edita los montos de una escala y guarda con el formato del servidor', async () => {
    vi.mocked(api.listarEscalas).mockResolvedValue([lv]);
    vi.mocked(api.editarEscala).mockResolvedValue(lv as any);
    render(<BonoRendimientoTab onError={vi.fn()} onOk={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText('Venta mínima de Gold'), { target: { value: '2100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar escala' }));
    await waitFor(() => expect(api.editarEscala).toHaveBeenCalled());
    const [id, cuerpo] = vi.mocked(api.editarEscala).mock.calls[0];
    expect(id).toBe(1);
    expect(cuerpo.niveles[0]).toEqual({ nombre: 'Gold', ventaMinima: 2100, bono: 60 });
  });

  it('no deja guardar niveles que no crecen', async () => {
    vi.mocked(api.listarEscalas).mockResolvedValue([lv]);
    render(<BonoRendimientoTab onError={vi.fn()} onOk={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    fireEvent.change(screen.getByLabelText('Venta mínima de Platinum'), { target: { value: '1500' } });
    expect(screen.getByRole('button', { name: 'Guardar escala' })).toBeDisabled();
  });

  it('un día sin cierre se confirma con motivo de al menos 10 letras', async () => {
    vi.mocked(api.listarEscalas).mockResolvedValue([lv]);
    vi.mocked(api.forzarDiaBono).mockResolvedValue({} as any);
    render(<BonoRendimientoTab onError={vi.fn()} onOk={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar sin cierre' }));
    const motivo = screen.getByLabelText('Motivo para confirmar 2026-12-06');
    fireEvent.change(motivo, { target: { value: 'corto' } });
    expect(screen.getByRole('button', { name: 'Confirmar' })).toBeDisabled();
    fireEvent.change(motivo, { target: { value: 'No se cerró la caja ese día' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(api.forzarDiaBono).toHaveBeenCalledWith('2026-12-06', 'No se cerró la caja ese día'));
  });

  it('apagado muestra el aviso; Prender bono lo prende de verdad y Prender simulado lo simula', async () => {
    vi.mocked(api.estadoBono).mockResolvedValue({ modo: 'APAGADO', activo: false, desde: null });
    vi.mocked(api.cambiarBono).mockResolvedValue({ modo: 'PRENDIDO', activo: true, desde: '2026-12-08' });
    vi.mocked(api.listarEscalas).mockResolvedValue([lv]);
    render(<BonoRendimientoTab onError={vi.fn()} onOk={vi.fn()} />);
    expect(await screen.findByText('Bono por rendimiento: APAGADO')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Prender simulado' }));
    await waitFor(() => expect(api.cambiarBono).toHaveBeenCalledWith('SIMULADO'));
    fireEvent.click(screen.getByRole('button', { name: 'Prender bono' }));
    await waitFor(() => expect(api.cambiarBono).toHaveBeenCalledWith('PRENDIDO'));
  });

  it('simulado avisa que no paga ni muestra la meta, y ofrece prender de verdad o apagar', async () => {
    vi.mocked(api.estadoBono).mockResolvedValue({ modo: 'SIMULADO', activo: false, desde: '2026-12-08' });
    vi.mocked(api.listarEscalas).mockResolvedValue([lv]);
    render(<BonoRendimientoTab onError={vi.fn()} onOk={vi.fn()} />);
    expect(await screen.findByText('Bono por rendimiento: SIMULADO')).toBeInTheDocument();
    expect(screen.getByText(/NO se paga, NO se suma a la planilla/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Prender simulado' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Prender bono' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apagar bono' })).toBeInTheDocument();
  });

  it('prendido ofrece apagarlo o pasarlo a simulado', async () => {
    vi.mocked(api.listarEscalas).mockResolvedValue([lv]);
    vi.mocked(api.cambiarBono).mockResolvedValue({ modo: 'APAGADO', activo: false, desde: '2026-12-01' });
    render(<BonoRendimientoTab onError={vi.fn()} onOk={vi.fn()} />);
    expect(await screen.findByText('Bono por rendimiento: PRENDIDO')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Apagar bono' }));
    await waitFor(() => expect(api.cambiarBono).toHaveBeenCalledWith('APAGADO'));
  });

  it('seguimiento: cuenta los días por bandera, suma el bono del período y deja ver 30 días', async () => {
    vi.mocked(api.listarEscalas).mockResolvedValue([lv]);
    vi.mocked(api.diasDelBono).mockResolvedValue([
      { fecha: '2026-12-08', estado: 'SIMULADO', escala: 'Lunes a viernes', nivel: 'Platinum', venta: 2558, bono: 120, motivo: null },
      { fecha: '2026-12-07', estado: 'SIMULADO', escala: 'Lunes a viernes', nivel: 'Gold', venta: 2100, bono: 60, motivo: null },
      { fecha: '2026-12-04', estado: 'SIMULADO', escala: 'Lunes a viernes', nivel: null, venta: 1500, bono: 0, motivo: null },
    ]);
    render(<BonoRendimientoTab onError={vi.fn()} onOk={vi.fn()} />);
    const resumen = await screen.findByTestId('resumen-bono');
    expect(resumen.textContent).toContain('1 día');
    expect(screen.getByTestId('bono-acumulado').textContent).toBe('S/ 180');
    expect(screen.getByLabelText('Llegó a Platinum')).toBeTruthy();
    expect(screen.getByLabelText('No llegó a ningún nivel')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '30 días' }));
    await waitFor(() => expect(api.diasDelBono).toHaveBeenCalledTimes(2));
  });
});

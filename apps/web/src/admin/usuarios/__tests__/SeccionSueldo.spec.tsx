import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SeccionSueldo } from '../SeccionSueldo';
import { ErrorApi } from '../../../comun/api';

const m = vi.hoisted(() => ({ obtener: vi.fn(), guardar: vi.fn() }));
vi.mock('../../asistencia/planillaApi', async (orig) => ({ ...(await orig<any>()), obtenerSueldo: m.obtener, guardarSueldo: m.guardar }));

const BOTON = { name: 'Usar el celular del usuario como celular de pago' };
const campo = () => screen.getByLabelText(/Celular de pago/) as HTMLInputElement;

describe('SeccionSueldo: sugerencia del celular de pago', () => {
  beforeEach(() => { m.obtener.mockReset(); m.guardar.mockReset().mockResolvedValue({}); });

  it('ofrece el celular del usuario enmascarado y lo copia al campo solo al pulsar', async () => {
    m.obtener.mockResolvedValue({ sueldo: null, celularUsuario: '987654123' });
    render(<SeccionSueldo partyId="7" />);
    const b = await screen.findByRole('button', BOTON);
    expect(b).toHaveTextContent('Usar el celular del usuario (···123)');
    expect(b.textContent).not.toContain('987654');
    expect(campo().value).toBe('');
    fireEvent.click(b);
    expect(campo().value).toBe('987654123');
    expect(screen.queryByRole('button', BOTON)).toBeNull();
    fireEvent.change(campo(), { target: { value: '911111111' } });
    expect(campo().value).toBe('911111111');
    expect(screen.getByRole('button', BOTON)).toBeInTheDocument();
  });

  it('sin celular no muestra nada', async () => {
    m.obtener.mockResolvedValue({ sueldo: null });
    render(<SeccionSueldo partyId="7" />);
    await waitFor(() => expect(m.obtener).toHaveBeenCalled());
    expect(screen.queryByRole('button', BOTON)).toBeNull();
  });

  it('prefiere el celular escrito sin guardar en el modal', async () => {
    m.obtener.mockResolvedValue({ sueldo: null, celularUsuario: '987654123' });
    render(<SeccionSueldo partyId="7" celularSugerido="955555999" />);
    expect(await screen.findByRole('button', BOTON)).toHaveTextContent('···999');
  });

  it('no se fuerza al guardar: sin pulsar, pagoCelular va vacío', async () => {
    m.obtener.mockResolvedValue({ sueldo: null, celularUsuario: '987654123' });
    render(<SeccionSueldo partyId="7" />);
    await screen.findByRole('button', BOTON);
    fireEvent.change(screen.getByLabelText(/Monto/), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar sueldo' }));
    await waitFor(() => expect(m.guardar).toHaveBeenCalled());
    expect(m.guardar.mock.calls[0][3].pagoCelular).toBe('');
  });

  it('muestra el historial con «Vigente desde» y manda la fecha elegida al guardar', async () => {
    m.obtener.mockResolvedValue({
      sueldo: { modalidad: 'MENSUAL', semanal: 346.15, mensual: 1500, metodo: 'DIAS_HORAS', diasMes: null, horasDia: null, tarifaHora: null },
      historial: [
        { modalidad: 'MENSUAL', semanal: 346.15, mensual: 1500, metodo: 'DIAS_HORAS', vigenteDesde: '2026-11-10', creadoEn: '2026-11-10T10:00:00Z' },
        { modalidad: 'MENSUAL', semanal: 230.77, mensual: 1000, metodo: 'DIAS_HORAS', vigenteDesde: null, creadoEn: '2026-10-01T10:00:00Z' },
      ],
    });
    render(<SeccionSueldo partyId="7" />);
    expect(await screen.findByText(/Vigente desde 10\/11\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/Desde siempre/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Vigente desde \(vacío/), { target: { value: '2026-11-05' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar sueldo' }));
    await waitFor(() => expect(m.guardar).toHaveBeenCalled());
    expect(m.guardar.mock.calls[0][3].vigenteDesde).toBe('2026-11-05');
  });
});

describe('SeccionSueldo: el botón principal del modal también guarda', () => {
  beforeEach(() => { m.obtener.mockReset(); m.guardar.mockReset().mockResolvedValue({}); });
  const SUELDO = { sueldo: { modalidad: 'SEMANAL', semanal: 300, mensual: 1300, metodo: 'TARIFA_HORA', diasMes: null, horasDia: null, tarifaHora: 8 } };

  it('sin cambios no llama al servidor; con la tarifa cambiada la guarda', async () => {
    m.obtener.mockResolvedValue(SUELDO);
    const ref = { current: null as null | (() => Promise<boolean>) };
    render(<SeccionSueldo partyId="7" guardarRef={ref} />);
    const tarifa = await screen.findByDisplayValue('8') as HTMLInputElement;
    expect(await ref.current!()).toBe(true);
    expect(m.guardar).not.toHaveBeenCalled();
    fireEvent.change(tarifa, { target: { value: '9.5' } });
    expect(screen.getByText('Cambios sin guardar')).toBeInTheDocument();
    let ok = false;
    await waitFor(async () => { ok = await ref.current!(); expect(m.guardar).toHaveBeenCalled(); });
    expect(ok).toBe(true);
    expect(m.guardar.mock.calls[0][3].tarifaHora).toBe(9.5);
  });
});

describe('SeccionSueldo: horas extra desde', () => {
  beforeEach(() => { m.obtener.mockReset(); m.guardar.mockReset().mockResolvedValue({}); });
  const campoHE = () => screen.getByLabelText('Horas extra desde (por período)') as HTMLInputElement;
  const sueldo = (extra: object) => ({ sueldo: { modalidad: 'MENSUAL', semanal: 0, mensual: 1500, metodo: 'DIAS_HORAS', ...extra } });

  it('lee el valor guardado y guarda null si se vacía', async () => {
    m.obtener.mockResolvedValue(sueldo({ horasExtraDesde: 240 }));
    const ref = { current: null as null | (() => Promise<boolean>) };
    render(<SeccionSueldo partyId="7" guardarRef={ref} />);
    await waitFor(() => expect(campoHE().value).toBe('240'));
    fireEvent.change(campoHE(), { target: { value: '' } });
    await waitFor(async () => { await ref.current!(); expect(m.guardar).toHaveBeenCalled(); });
    expect(m.guardar.mock.calls[0][3].horasExtraDesde).toBeNull();
  });

  it('guarda el número con un decimal', async () => {
    m.obtener.mockResolvedValue(sueldo({}));
    const ref = { current: null as null | (() => Promise<boolean>) };
    render(<SeccionSueldo partyId="7" guardarRef={ref} />);
    await waitFor(() => expect(m.obtener).toHaveBeenCalled());
    fireEvent.change(await screen.findByLabelText('Horas extra desde (por período)'), { target: { value: '240.5' } });
    await waitFor(async () => { await ref.current!(); expect(m.guardar).toHaveBeenCalled(); });
    expect(m.guardar.mock.calls[0][3].horasExtraDesde).toBe(240.5);
  });

  it.each(['0', '745', '10.25'])('rechaza %s con mensaje y no guarda', async (v) => {
    m.obtener.mockResolvedValue(sueldo({}));
    const ref = { current: null as null | (() => Promise<boolean>) };
    render(<SeccionSueldo partyId="7" guardarRef={ref} />);
    fireEvent.change(await screen.findByLabelText('Horas extra desde (por período)'), { target: { value: v } });
    expect(await ref.current!()).toBe(false);
    expect(m.guardar).not.toHaveBeenCalled();
    expect((await screen.findAllByRole('alert'))[0].textContent).toMatch(/horas extra desde/i);
  });

  it('el texto de la unidad cambia con la modalidad', async () => {
    m.obtener.mockResolvedValue(sueldo({}));
    render(<SeccionSueldo partyId="7" />);
    expect(await screen.findByText(/horas al mes\./)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Se paga'), { target: { value: 'SEMANAL' } });
    expect(screen.getByText(/horas por semana\./)).toBeInTheDocument();
  });
});

describe('SeccionSueldo: días de descanso pagados', () => {
  beforeEach(() => { m.obtener.mockReset(); m.guardar.mockReset().mockResolvedValue({}); });
  const base = { modalidad: 'MENSUAL', semanal: 346.15, mensual: 1500, metodo: 'DIAS_HORAS' };

  it('sin «Horas extra desde» las casillas están deshabilitadas con su ayuda', async () => {
    m.obtener.mockResolvedValue({ sueldo: { ...base, horasExtraDesde: null, descansosPagados: [] } });
    render(<SeccionSueldo partyId="7" />);
    expect(await screen.findByText('Primero indica «Horas extra desde».')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Dom' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Horas extra desde (por período)'), { target: { value: '240' } });
    expect(screen.getByRole('checkbox', { name: 'Dom' })).not.toBeDisabled();
    expect(screen.getByRole('group', { name: 'Días de descanso pagados' })).toBeInTheDocument();
  });

  it('lee los días guardados, marca la edición como cambio y guarda el arreglo ordenado', async () => {
    m.obtener.mockResolvedValue({ sueldo: { ...base, horasExtraDesde: 240, descansosPagados: [0, 6] } });
    render(<SeccionSueldo partyId="7" />);
    expect(await screen.findByRole('checkbox', { name: 'Dom' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Sáb' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Lun' })).not.toBeChecked();
    expect(screen.queryByText('Cambios sin guardar')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Lun' }));
    expect(screen.getByText('Cambios sin guardar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar sueldo' }));
    await waitFor(() => expect(m.guardar).toHaveBeenCalled());
    expect(m.guardar.mock.calls[0][3].descansosPagados).toEqual([0, 1, 6]);
  });

  it('ninguna marcada guarda []; y un sueldo sin el campo se lee como vacío', async () => {
    m.obtener.mockResolvedValue({ sueldo: { ...base, horasExtraDesde: 240 } });
    render(<SeccionSueldo partyId="7" />);
    await waitFor(() => expect(m.obtener).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Vie' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Vie' }));
    expect(screen.queryByText('Cambios sin guardar')).toBeNull();
    fireEvent.change(screen.getByLabelText(/Monto/), { target: { value: '1600' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar sueldo' }));
    await waitFor(() => expect(m.guardar).toHaveBeenCalled());
    expect(m.guardar.mock.calls[0][3].descansosPagados).toEqual([]);
  });

  it('si el período anterior sigue sin pagar, pregunta y reenvía con la fecha de ese período o con soloDesdeHoy', async () => {
    const aviso = new ErrorApi('PERIODO_ANTERIOR_ABIERTO', 'abierto', 409, { desde: '2026-12-01', anteriorDesde: '2026-11-01', anteriorHasta: '2026-11-30' });
    m.obtener.mockResolvedValue({ sueldo: null });
    m.guardar.mockRejectedValueOnce(aviso).mockResolvedValue({});
    render(<SeccionSueldo partyId="7" />);
    fireEvent.change(await screen.findByLabelText(/Monto/), { target: { value: '100' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar sueldo' }));
    expect(await screen.findByText(/Este cambio rige desde el 01\/12\/2026/)).toBeInTheDocument();
    expect(screen.getByText(/01\/11\/2026 al 30\/11\/2026/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sí, aplicar también al período anterior/ }));
    await waitFor(() => expect(m.guardar).toHaveBeenCalledTimes(2));
    expect(m.guardar.mock.calls[1][3].vigenteDesde).toBe('2026-11-01');
    expect(screen.queryByText(/Este cambio rige desde/)).toBeNull();

    m.guardar.mockReset().mockRejectedValueOnce(aviso).mockResolvedValue({});
    fireEvent.change(screen.getByLabelText(/Monto/), { target: { value: '200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar sueldo' }));
    fireEvent.click(await screen.findByRole('button', { name: /No, solo desde el 01\/12\/2026/ }));
    await waitFor(() => expect(m.guardar).toHaveBeenCalledTimes(2));
    expect(m.guardar.mock.calls[1][3].soloDesdeHoy).toBe(true);
  });

  it('descanso fijo: manda días y horas al guardar (con «Horas extra desde»), y vacío manda null', async () => {
    m.obtener.mockResolvedValue({ sueldo: null });
    render(<SeccionSueldo partyId="7" />);
    fireEvent.change(await screen.findByLabelText(/Monto/), { target: { value: '2000' } });
    fireEvent.change(screen.getByLabelText('Horas extra desde (por período)'), { target: { value: '240' } });
    fireEvent.change(screen.getByLabelText('Descanso fijo: días por período'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Horas por día de descanso'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar sueldo' }));
    await waitFor(() => expect(m.guardar).toHaveBeenCalled());
    expect([m.guardar.mock.calls[0][3].descansoFijoDias, m.guardar.mock.calls[0][3].descansoFijoHoras]).toEqual([4, 8]);
    fireEvent.change(screen.getByLabelText('Descanso fijo: días por período'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Horas por día de descanso'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar sueldo' }));
    await waitFor(() => expect(m.guardar).toHaveBeenCalledTimes(2));
    expect([m.guardar.mock.calls[1][3].descansoFijoDias, m.guardar.mock.calls[1][3].descansoFijoHoras]).toEqual([null, null]);
  });
});

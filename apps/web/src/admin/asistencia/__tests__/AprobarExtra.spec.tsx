import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const aprobar = vi.fn();
vi.mock('../planillaApi', async (orig) => ({ ...(await orig<any>()), aprobarExtra: (...a: any[]) => aprobar(...a) }));

import { PestanaAsistencia, ResumenExtraSemanas } from '../PlanillaPersonaAsistencia';

const dia = { jornada: '2026-11-10', estado: 'SALIO_DESPUES', programadaMin: 540, trabajadaMin: 540, tardanzaMin: 0, salidaAnticipadaMin: 0, extraMin: 33, extraAprobada: false, extraAprobadaEn: null, extraPendiente: true, marcas: [], ganado: 60 };
const montar = (ejecutar: any) => {
  const c: any = { d: { partyId: 15, dias: [dia] }, r: { ganado: 60, extraMin: 33, extraAprobadaMin: 0, pagoExtra: 0 }, pagado: false, ocupado: false, faltan: 0, penal: 0, detallePenal: [], ejecutar };
  return render(<PestanaAsistencia c={c} />);
};

describe('Aprobar horas extra desde la tabla', () => {
  it('pide confirmación, aprueba y muestra el aviso de éxito', async () => {
    aprobar.mockResolvedValue({ ok: true });
    const ejecutar = vi.fn(async (fn: () => Promise<unknown>) => { await fn(); });
    montar(ejecutar);
    fireEvent.click(screen.getByLabelText('Aprobar las horas extra del 2026-11-10'));
    expect(aprobar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, aprobar' }));
    await waitFor(() => expect(aprobar).toHaveBeenCalledWith(15, '2026-11-10', true));
    expect(await screen.findByText(/aprobadas correctamente/)).toBeTruthy();
  });

  it('cancelar no aprueba nada', () => {
    const ejecutar = vi.fn();
    montar(ejecutar);
    fireEvent.click(screen.getByLabelText('Aprobar las horas extra del 2026-11-10'));
    fireEvent.click(screen.getByRole('button', { name: 'No, cancelar' }));
    expect(ejecutar).not.toHaveBeenCalled();
  });

  it('muestra también los días de descanso sin marcas, en gris', () => {
    const descanso = { ...dia, jornada: '2026-11-12', estado: 'DESCANSO', programadaMin: 0, trabajadaMin: 0, extraMin: 0, extraPendiente: false, ganado: 0 };
    const c: any = { d: { partyId: 15, dias: [dia, descanso] }, r: { ganado: 60, extraMin: 33, extraAprobadaMin: 0, pagoExtra: 0 }, pagado: false, ocupado: false, faltan: 0, penal: 0, detallePenal: [], ejecutar: vi.fn() };
    const { container } = render(<PestanaAsistencia c={c} />);
    expect(container.querySelector('#dia-2026-11-12.pp-fila-descanso')).toBeTruthy();
    expect(container.querySelector('#dia-2026-11-10.pp-fila-descanso')).toBeNull();
  });

  it('semana con extra: resume cuánto hay y cuánto falta aprobar; día aprobado sigue visible', () => {
    const aprobado = { ...dia, jornada: '2026-11-11', extraMin: 60, extraAprobada: true, extraPendiente: false };
    const c: any = { d: { partyId: 15, dias: [dia, aprobado] }, r: { ganado: 60, extraMin: 93, extraAprobadaMin: 60, pagoExtra: 0 }, pagado: false, ocupado: false, faltan: 0, penal: 0, detallePenal: [], ejecutar: vi.fn() };
    render(<PestanaAsistencia c={c} />);
    expect(screen.getByTestId('extra-semanas').textContent).toMatch(/93 min de extra \(33 por aprobar, 60 aprobados\)/);
  });

  it('semana con falta y días largos: la extra del día sigue aprobable y no hay texto de hora normal', () => {
    const falta = { ...dia, jornada: '2026-11-16', estado: 'FALTA', programadaMin: 540, trabajadaMin: 0, extraMin: 0, extraPendiente: false };
    const largo = { ...dia, jornada: '2026-11-17', extraMin: 120, extraAprobada: false, extraPendiente: true };
    const c: any = { d: { partyId: 15, dias: [falta, largo] }, r: { ganado: 60, extraMin: 120, extraAprobadaMin: 0, pagoExtra: 0 }, pagado: false, ocupado: false, faltan: 0, penal: 0, detallePenal: [], ejecutar: vi.fn() };
    render(<PestanaAsistencia c={c} />);
    expect(screen.getByTestId('extra-semanas').textContent).toMatch(/120 min de extra \(120 por aprobar, 0 aprobados\)/);
    expect(screen.queryByText(/hora normal/)).toBeNull();
    expect(screen.getByLabelText(/Aprobar las horas extra del 2026-11-17/)).toBeTruthy();
  });
});

describe('Modo planilla: la extra es automática y el check la quita o la restituye', () => {
  const rPlanilla = { ganado: 600, extraMin: 120, extraAprobadaMin: 120, pagoExtra: 40, umbralExtraHoras: 20, horasPeriodoMin: 1800, extraSobreUmbralMin: 0, recargoExtra: 0, programadaMin: 2700, trabajadaMin: 1800, pagoTrabajado: 600, pagoDescansos: 0, descansosPagadosDias: [], descansosPagadosMin: 0, descansosFijos: null, penalidadTardanza: 0, adicional: 0 };
  const automatica = { ...dia, extraAprobada: true, extraPendiente: false };
  const quitada = { ...dia, jornada: '2026-11-11', extraMin: 120, extraAprobada: false, extraQuitada: true, extraPendiente: false };
  const montarPlanilla = (ejecutar: any) => {
    const c: any = { d: { partyId: 15, dias: [automatica, quitada] }, r: rPlanilla, pagado: false, ocupado: false, faltan: 0, penal: 0, detallePenal: [], ejecutar };
    return render(<PestanaAsistencia c={c} />);
  };

  it('el día automático aparece marcado y dice que se desmarca para quitar; quitarla llama a aprobarExtra(false) tras confirmar', async () => {
    aprobar.mockResolvedValue({ ok: true, modo: 'PLANILLA' });
    aprobar.mockClear();
    const ejecutar = vi.fn(async (fn: () => Promise<unknown>) => { await fn(); });
    montarPlanilla(ejecutar);
    const check = screen.getByLabelText('Aprobar las horas extra del 2026-11-10') as HTMLInputElement;
    expect(check.checked).toBe(true);
    expect(screen.getAllByText('Automática (desmarca para quitar)').length).toBeGreaterThan(0);
    fireEvent.click(check);
    expect(aprobar).not.toHaveBeenCalled();
    expect(screen.getByText(/dejan de sumarse al total del período/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sí, quitar' }));
    await waitFor(() => expect(aprobar).toHaveBeenCalledWith(15, '2026-11-10', false));
    expect(await screen.findByText(/Pago quitado/)).toBeTruthy();
  });

  it('el día quitado aparece desmarcado con «Quitada por el administrador»; restituirla llama a aprobarExtra(true)', async () => {
    aprobar.mockClear();
    aprobar.mockResolvedValue({ ok: true, modo: 'PLANILLA' });
    const ejecutar = vi.fn(async (fn: () => Promise<unknown>) => { await fn(); });
    montarPlanilla(ejecutar);
    const check = screen.getByLabelText('Aprobar las horas extra del 2026-11-11') as HTMLInputElement;
    expect(check.checked).toBe(false);
    expect(screen.getByText('Quitada por el administrador')).toBeTruthy();
    fireEvent.click(check);
    fireEvent.click(screen.getByRole('button', { name: 'Sí, restituir' }));
    await waitFor(() => expect(aprobar).toHaveBeenCalledWith(15, '2026-11-11', true));
    expect(await screen.findByText(/Pago restituido/)).toBeTruthy();
  });

  it('el resumen por semana no cuenta la quitada como pendiente de aprobar', () => {
    render(<ResumenExtraSemanas dias={[automatica, quitada] as any} />);
    expect(screen.getByTestId('extra-semanas').textContent).toMatch(/153 min de extra \(0 por aprobar, 33 aprobados, 120 quitados\)/);
  });
});

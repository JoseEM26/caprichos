import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as planillaApi from '../planillaApi';
import { PestanaDescuentos } from '../PlanillaPersonaDescuentos';

const resultado = { programadaMin: 0, trabajadaMin: 0, tardanzaMin: 0, salidaAnticipadaMin: 0, extraMin: 0, extraAprobadaMin: 0, valorHora: 0, pagoTrabajado: 0, pagoExtra: 0, ganado: 0, consumosCobrados: 0, consumosPendientes: 0, descuentos: 0, adelantos: 0, neto: 0 };
const base: any = { partyId: 7, nombre: 'Persona Prueba', sueldo: { modalidad: 'SEMANAL', semanal: 300 }, estado: 'ABIERTO', periodoId: null, toleranciaMin: 5, pendientes: 0, resultado, dias: [], ajustes: [], cuotas: [], recurrentes: [], consumos: [] };
const ctl = (periodo: { desde: string; hasta: string }): any => ({
  d: { ...base, periodo }, r: resultado, pagado: false, ocupado: false, guardando: null,
  ejecutar: vi.fn(async (fn: () => Promise<unknown>) => { await fn(); }), cargar: vi.fn(async () => undefined), seleccionar: vi.fn(),
  antSinCobrar: [], antTotal: 0, sinDescontarAnt: false, setSinDescontarAnt: vi.fn(),
});

describe('Registrar descuento o bono (planilla de una persona)', () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it('elige Bono, llena monto y nota y registra con la fecha mostrada', async () => {
    const crear = vi.spyOn(planillaApi, 'crearAjuste').mockResolvedValue({} as any);
    const c = ctl({ desde: '2026-11-23', hasta: '2026-11-29' });
    render(<PestanaDescuentos c={c} />);
    fireEvent.click(screen.getByText('＋ Registrar descuento o bono'));
    const grupo = screen.getByText(/Nuevo descuento \(producto dañado/).closest('fieldset')!;
    const q = (t: string) => Array.from(grupo.querySelectorAll('label')).find((l) => l.textContent?.startsWith(t))!.querySelector('input,select,textarea') as HTMLElement;
    fireEvent.change(q('Tipo'), { target: { value: 'BONO' } });
    fireEvent.change(q('Monto'), { target: { value: '20' } });
    fireEvent.change(q('Nota'), { target: { value: 'Bono por buen servicio' } });
    const boton = screen.getByRole('button', { name: 'Registrar bono' });
    expect(boton).not.toBeDisabled();
    fireEvent.click(boton);
    await vi.waitFor(() => expect(crear).toHaveBeenCalled());
    expect(crear).toHaveBeenCalledWith('BONO', expect.objectContaining({ partyId: 7, monto: 20, motivo: 'Bono por buen servicio' }));
    const fecha = crear.mock.calls[0][1].fecha;
    // la fecha enviada debe caer dentro del período que se está viendo
    expect(fecha >= '2026-11-23' && fecha <= '2026-11-29').toBe(true);
  });
});

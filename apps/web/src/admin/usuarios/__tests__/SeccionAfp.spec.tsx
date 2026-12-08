import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { SeccionAfp } from '../SeccionAfp';

const m = vi.hoisted(() => ({ obtener: vi.fn(), guardar: vi.fn(), tasa: vi.fn() }));
vi.mock('../../asistencia/planillaApi', async (orig) => ({ ...(await orig<any>()), obtenerAfp: m.obtener, guardarAfp: m.guardar, guardarTasaAfp: m.tasa }));

const TASAS = [
  { codigo: 'HABITAT', nombre: 'AFP Habitat', aporte: 0.1, comisionFlujo: 0.0147, comisionMixta: 0, prima: 0.0137, activo: true },
  { codigo: 'ONP', nombre: 'ONP', aporte: 0.13, comisionFlujo: 0, comisionMixta: 0, prima: 0 , activo: true },
  { codigo: 'NINGUNO', nombre: 'Sin descuento', aporte: 0, comisionFlujo: 0, comisionMixta: 0, prima: 0, activo: true },
];

describe('SeccionAfp', () => {
  beforeEach(() => { m.obtener.mockReset().mockResolvedValue({ tasas: TASAS, afp: null }); m.guardar.mockReset(); m.tasa.mockReset(); });

  it('sin AFP muestra solo el selector (sin la opción NINGUNO) y guardar la quita', async () => {
    m.guardar.mockResolvedValue({ tasas: TASAS, afp: null });
    render(<SeccionAfp partyId="7" />);
    await screen.findByRole('option', { name: 'AFP Habitat' });
    expect(screen.queryByRole('option', { name: 'Sin descuento' })).toBeInTheDocument(); // la opción vacía
    expect(screen.queryByLabelText(/Asignación familiar/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar AFP' }));
    await waitFor(() => expect(m.guardar).toHaveBeenCalledWith(7, { codigo: null }));
  });

  it('asigna Habitat con asignación familiar y % propio en fracción', async () => {
    m.guardar.mockResolvedValue({ tasas: TASAS, afp: { codigo: 'HABITAT', comisionTipo: 'MIXTA', asignacionFamiliar: 113, afProrratear: true, pctAporte: null, pctPrima: null, pctComision: 0.0155, sisPct: 0 } });
    render(<SeccionAfp partyId="7" />);
    await screen.findByRole('option', { name: 'AFP Habitat' });
    fireEvent.change(screen.getByLabelText('Sistema de pensiones'), { target: { value: 'HABITAT' } });
    fireEvent.change(screen.getByLabelText('Comisión'), { target: { value: 'MIXTA' } });
    fireEvent.change(screen.getByLabelText(/Asignación familiar/), { target: { value: '113' } });
    fireEvent.change(screen.getByLabelText(/Comisión propia/), { target: { value: '1.55' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar AFP' }));
    await waitFor(() => expect(m.guardar).toHaveBeenCalledWith(7, { codigo: 'HABITAT', comisionTipo: 'MIXTA', asignacionFamiliar: 113, afProrratear: true, pctAporte: null, pctPrima: null, pctComision: 0.0155, sisPct: 0 }));
    expect(await screen.findByText('AFP guardada.')).toBeInTheDocument();
  });

  it('edita una tasa en porcentaje y la manda como fracción', async () => {
    m.tasa.mockResolvedValue(TASAS);
    render(<SeccionAfp partyId="7" />);
    await screen.findByRole('option', { name: 'AFP Habitat' });
    fireEvent.click(screen.getByRole('button', { name: 'Ver y editar tasas' }));
    fireEvent.change(screen.getByLabelText('Com. flujo % AFP Habitat'), { target: { value: '1.5' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Guardar' })[0]);
    await waitFor(() => expect(m.tasa).toHaveBeenCalledWith('HABITAT', { aporte: 0.1, comisionFlujo: 0.015, comisionMixta: 0, prima: 0.0137, activo: true }));
  });
});

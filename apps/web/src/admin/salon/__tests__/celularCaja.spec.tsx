import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import {
  celularCajaCanonico,
  celularCajaAlEscribir,
  celularGuardadoAEditable,
} from '../componentes/celularCaja';

vi.mock('../../../comun/api', () => ({ api: { get: vi.fn().mockResolvedValue(null) } }));

import { api } from '../../../comun/api';
import { useCuentaPorCelular } from '../componentes/clienteCuenta';

describe('celularCajaCanonico (Caja y mozo)', () => {
  it('números peruanos siguen igual', () => {
    expect(celularCajaCanonico('987654321')).toBe('987654321');
    expect(celularCajaCanonico('987 654-321')).toBe('987654321');
    expect(celularCajaCanonico('+51 987654321')).toBe('987654321');
  });

  it('+52… es válido y conserva el código de país', () => {
    expect(celularCajaCanonico('+52 81 1037 9342')).toBe('+528110379342');
  });

  it('letras, muy corto, muy largo y el relleno son inválidos', () => {
    expect(celularCajaCanonico('+52 abc')).toBeNull();
    expect(celularCajaCanonico('+52 81 10')).toBeNull();
    expect(celularCajaCanonico('+5281103793421234567')).toBeNull();
    expect(celularCajaCanonico('98765abc')).toBeNull();
    expect(celularCajaCanonico('999999999')).toBeNull();
    expect(celularCajaCanonico('')).toBeNull();
  });

  it('al escribir, con + se deja el código de país; sin + sigue la regla de 9 dígitos', () => {
    expect(celularCajaAlEscribir('+52 81 1037 9342')).toBe('+528110379342');
    expect(celularCajaAlEscribir('987654321999')).toBe('987654321');
    expect(celularCajaAlEscribir('51 987654321')).toBe('987654321');
  });
});

describe('celularGuardadoAEditable (al editar un pedido)', () => {
  it('un extranjero guardado solo con dígitos vuelve con su «+»', () => {
    expect(celularGuardadoAEditable('528110379342')).toBe('+528110379342');
    expect(celularGuardadoAEditable('+528110379342')).toBe('+528110379342');
  });

  it('un peruano guardado queda en 9 dígitos; lo que no es número se deja tal cual', () => {
    expect(celularGuardadoAEditable('51987654321')).toBe('987654321');
    expect(celularGuardadoAEditable('987654321')).toBe('987654321');
    expect(celularGuardadoAEditable('wa-user:PE.12345678')).toBe('wa-user:PE.12345678');
    expect(celularGuardadoAEditable(null)).toBe('');
  });
});

describe('useCuentaPorCelular con número extranjero', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockClear();
  });

  it('no busca cuenta para +52… (sin cuenta ni puntos)', async () => {
    const { result } = renderHook(() => useCuentaPorCelular(celularCajaCanonico('+52 81 1037 9342') ?? ''));
    await waitFor(() => expect(result.current.buscando).toBe(false));
    expect(api.get).not.toHaveBeenCalled();
    expect(result.current.cuenta).toBeNull();
  });

  it('sí busca cuenta para un celular peruano', async () => {
    renderHook(() => useCuentaPorCelular('987654321'));
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/admin/clientes/por-telefono/987654321'));
  });
});

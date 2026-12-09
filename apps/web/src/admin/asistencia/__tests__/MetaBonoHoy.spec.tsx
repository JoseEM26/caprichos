import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MetaBonoHoy } from '../MetaBonoHoy';
import { api } from '../../../comun/api';

vi.mock('../../../comun/api', () => ({ api: { get: vi.fn() } }));

describe('MetaBonoHoy', () => {
  it('muestra la barra de avance y avisa que es simulado', async () => {
    vi.mocked(api.get).mockResolvedValue({ visible: true, simulado: true, nivel: 'Gold', siguiente: 'Platinum', falta: 400, porcentaje: 84, avanceBarra: 40, venta: 2100, niveles: [{ nombre: 'Gold', alcanzado: true, ventaMinima: 2000, bono: 60 }, { nombre: 'Platinum', alcanzado: false, ventaMinima: 2500, bono: 120 }, { nombre: 'Diamond', alcanzado: false, ventaMinima: 3000, bono: 200 }] });
    render(<MetaBonoHoy />);
    expect((await screen.findByRole('progressbar')).getAttribute('aria-valuenow')).toBe('40');
    expect(screen.getByTestId('meta-bono-porcentaje').textContent).toContain('Van al 84% del BONO PLATINUM');
    expect(screen.getByTestId('meta-bono-simulado')).toBeTruthy();
    // una bandera por nivel: Gold encendida, las otras apagadas, y el administrador ve cuánto pide cada una
    expect(screen.getByTestId('bandera-gold').getAttribute('data-alcanzado')).toBe('si');
    expect(screen.getByTestId('bandera-diamond').getAttribute('data-alcanzado')).toBe('no');
    expect(screen.getByText('desde S/ 3,000')).toBeTruthy();
  });

  it('en producción real no dice simulado, y sin meta no pinta nada', async () => {
    vi.mocked(api.get).mockResolvedValue({ visible: true, simulado: false, nivel: 'Gold', siguiente: 'Platinum', falta: 400, porcentaje: 84, avanceBarra: 40, venta: 2100, niveles: [{ nombre: 'Gold', alcanzado: true, ventaMinima: 2000, bono: 60 }, { nombre: 'Platinum', alcanzado: false, ventaMinima: 2500, bono: 120 }, { nombre: 'Diamond', alcanzado: false, ventaMinima: 3000, bono: 200 }] });
    const { unmount } = render(<MetaBonoHoy />);
    await screen.findByRole('progressbar');
    expect(screen.queryByTestId('meta-bono-simulado')).toBeNull();
    unmount();
    vi.mocked(api.get).mockResolvedValue({ visible: false });
    const { container } = render(<MetaBonoHoy />);
    await new Promise((r) => setTimeout(r, 20));
    expect(container.textContent).toBe('');
  });
});

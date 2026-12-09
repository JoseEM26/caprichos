import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MetaBonoHoy } from '../MetaBonoHoy';
import { api } from '../../../comun/api';

vi.mock('../../../comun/api', () => ({ api: { get: vi.fn() } }));

describe('MetaBonoHoy', () => {
  it('muestra la barra de avance y avisa que es simulado', async () => {
    vi.mocked(api.get).mockResolvedValue({ visible: true, simulado: true, nivel: 'Gold', siguiente: 'Platinum', falta: 400, porcentaje: 84 });
    render(<MetaBonoHoy />);
    expect((await screen.findByRole('progressbar')).getAttribute('aria-valuenow')).toBe('84');
    expect(screen.getByTestId('meta-bono-porcentaje').textContent).toContain('Van al 84% del BONO PLATINUM');
    expect(screen.getByTestId('meta-bono-simulado')).toBeTruthy();
  });

  it('en producción real no dice simulado, y sin meta no pinta nada', async () => {
    vi.mocked(api.get).mockResolvedValue({ visible: true, simulado: false, nivel: 'Gold', siguiente: 'Platinum', falta: 400, porcentaje: 84 });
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

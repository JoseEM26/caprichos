import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MetaBonoHoy } from '../MetaBonoHoy';
import { api } from '../../../comun/api';

vi.mock('../../../comun/api', () => ({ api: { get: vi.fn() } }));

describe('MetaBonoHoy', () => {
  beforeEach(() => vi.clearAllMocks());

  it('muestra lo que falta para el siguiente nivel', async () => {
    vi.mocked(api.get).mockResolvedValue({ visible: true, nivel: 'Gold', siguiente: 'Platinum', falta: 400 });
    render(<MetaBonoHoy />);
    expect(await screen.findByText('🏆 Faltan S/ 400 para BONO PLATINUM')).toBeInTheDocument();
    expect(screen.getByText('Hoy van en Gold')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/admin/mi-asistencia/bono');
  });

  it('en el nivel más alto lo celebra', async () => {
    vi.mocked(api.get).mockResolvedValue({ visible: true, nivel: 'Diamond', siguiente: null, falta: null });
    render(<MetaBonoHoy />);
    expect(await screen.findByText('🏆 ¡Llegaron al BONO DIAMOND de hoy!')).toBeInTheDocument();
  });

  it('quien no marcó, o un día sin escala, no ve nada', async () => {
    vi.mocked(api.get).mockResolvedValue({ visible: false });
    const { container } = render(<MetaBonoHoy />);
    await vi.waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});

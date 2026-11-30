import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { CampoFotoOferta } from '../CampoFotoOferta';
import { ofertasApi } from '../ofertasApi';

afterEach(() => vi.restoreAllMocks());

const archivo = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });

describe('CampoFotoOferta', () => {
  it('sin foto muestra la letra y, al subir, avisa la url y el id del archivo', async () => {
    const sube = vi.spyOn(ofertasApi, 'subirFoto').mockResolvedValue({ id: '9', url: '/img/a.jpg' });
    const alCambiar = vi.fn();
    const { container } = render(<CampoFotoOferta url={null} alCambiar={alCambiar} letra="🎁" />);
    expect(screen.getByText('🎁')).toBeTruthy();
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [archivo] } });
    await waitFor(() => expect(alCambiar).toHaveBeenCalledWith('/img/a.jpg', '9'));
    expect(sube).toHaveBeenCalledWith(archivo);
  });

  it('con foto muestra la vista previa y «Quitar foto» avisa null y null', () => {
    const alCambiar = vi.fn();
    render(<CampoFotoOferta url="/img/a.jpg" alCambiar={alCambiar} />);
    expect(screen.getByAltText('Vista previa').getAttribute('src')).toBe('/img/a.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Quitar foto' }));
    expect(alCambiar).toHaveBeenCalledWith(null, null);
  });
});

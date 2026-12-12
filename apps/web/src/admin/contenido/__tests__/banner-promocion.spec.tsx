import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PopoverBanners } from '../PopoverBanners';
import type { BannerImagen } from '../../../carta/CarruselBanners';

vi.mock('../edicion/subirFoto', () => ({ subirFotoEdicion: vi.fn() }));

const banner = (enlace?: BannerImagen['enlace']): BannerImagen => ({ id: 'a', url: '/a.webp', alt: 'alt', activo: true, enlace });
const ofertas = [{ id: '5', nombre: 'SOLO HOY 6 DONUTS' }, { id: '6', nombre: 'Combo Dúo (fuera de horario)' }];
const montar = (b: BannerImagen, alCambiar = vi.fn()) => {
  render(<PopoverBanners imagenes={[b]} intervaloSeg={5} categorias={[]} productos={[{ id: '1', nombre: 'SALCHIPAPA' }]} ofertas={ofertas} onIntervalo={() => {}} onImagenes={alCambiar} />);
  return alCambiar;
};

describe('Banners del Diseñador: destino promoción', () => {
  it('el selector ofrece «Una promoción» junto a «Un producto» y al elegirla guarda la primera', () => {
    const cambia = montar(banner());
    expect(screen.getByRole('option', { name: 'Un producto' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Enlace del banner 1'), { target: { value: 'OFERTA' } });
    expect(cambia.mock.calls.at(-1)![0][0].enlace).toEqual({ tipo: 'OFERTA', valor: '5' });
  });

  it('la lista de destino trae las promociones y elegir otra la guarda', () => {
    const cambia = montar(banner({ tipo: 'OFERTA', valor: '5' }));
    const destino = screen.getByLabelText('Destino del banner 1');
    expect(Array.from(destino.querySelectorAll('option')).map((o) => o.textContent)).toEqual(['SOLO HOY 6 DONUTS', 'Combo Dúo (fuera de horario)']);
    fireEvent.change(destino, { target: { value: '6' } });
    expect(cambia.mock.calls.at(-1)![0][0].enlace).toEqual({ tipo: 'OFERTA', valor: '6' });
  });

  it('una promoción que ya no está muestra «Promoción no disponible» sin romper y se puede cambiar', () => {
    montar(banner({ tipo: 'OFERTA', valor: '77' }));
    expect(screen.getByRole('option', { name: 'Promoción no disponible' })).toBeInTheDocument();
    expect(screen.getByRole('alert').textContent).toContain('promoción');
  });

  it('el selector lista «Ver promociones (Descuentos)» (también sin promociones) y al elegirla guarda el tipo sin id', () => {
    const cambia = montar(banner());
    expect(screen.getByRole('option', { name: 'Ver promociones (Descuentos)' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Enlace del banner 1'), { target: { value: 'PROMOCIONES' } });
    expect(cambia.mock.calls.at(-1)![0][0].enlace).toEqual({ tipo: 'PROMOCIONES' });
  });
});

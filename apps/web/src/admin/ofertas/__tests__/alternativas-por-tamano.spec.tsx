import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AlternativasParte } from '../AlternativasParte';
import { partesParaGuardar } from '../partesComboModelo';
import type { AlternativaParteItem, ComboParteItem } from '../ofertasApi';

const productos = [
  { id: '5', nombre: 'Club Sandwich', precio: 15 },
  { id: '7', nombre: 'Empanada', precio: 6 },
];

describe('Alternativas por tamaño: selector «Vale para» (admin)', () => {
  it('no aparece con un solo tamaño', () => {
    render(
      <AlternativasParte principalId="5" alternativas={[{ id: '7', nombre: 'Empanada', cantidad: 1, disponible: true }]} productos={productos} tamanos={['Junior']} onCambiar={vi.fn()} />,
    );
    expect(screen.queryByLabelText('Vale para Empanada')).toBeNull();
  });

  it('aparece con 2 o más tamaños, por defecto «Todos los tamaños», y guarda el tamaño elegido', () => {
    const onCambiar = vi.fn();
    render(
      <AlternativasParte
        principalId="5"
        alternativas={[{ id: '7', nombre: 'Empanada', cantidad: 1, disponible: true }]}
        productos={productos}
        tamanos={['Junior', 'Regular']}
        onCambiar={onCambiar}
      />,
    );
    const selector = screen.getByLabelText('Vale para Empanada') as HTMLSelectElement;
    expect(selector.value).toBe('');
    expect(screen.getByRole('option', { name: 'Todos los tamaños' })).toBeInTheDocument();
    fireEvent.change(selector, { target: { value: 'Regular' } });
    expect(onCambiar).toHaveBeenCalledWith([expect.objectContaining({ id: '7', tamanoNombre: 'Regular' })]);
  });

  it('volver a «Todos los tamaños» deja la alternativa sin tamaño', () => {
    const onCambiar = vi.fn();
    render(
      <AlternativasParte
        principalId="5"
        alternativas={[{ id: '7', nombre: 'Empanada', cantidad: 1, disponible: true, tamanoNombre: 'Junior' }]}
        productos={productos}
        tamanos={['Junior', 'Regular']}
        onCambiar={onCambiar}
      />,
    );
    expect((screen.getByLabelText('Vale para Empanada') as HTMLSelectElement).value).toBe('Junior');
    fireEvent.change(screen.getByLabelText('Vale para Empanada'), { target: { value: '' } });
    expect(onCambiar).toHaveBeenCalledWith([expect.objectContaining({ id: '7', tamanoNombre: null })]);
  });

  it('al guardar, quita las alternativas de un tamaño que ya no existe y deja las de todos', () => {
    const partes: ComboParteItem[] = [
      {
        id: '1',
        tipo: 'FIJO',
        tipoParte: 'FIJO',
        cantidad: 1,
        categorias: [],
        productos: ['5'],
        alternativas: [
          { id: '7', nombre: 'Empanada', cantidad: 1, disponible: true, tamanoNombre: 'Junior' },
          { id: '8', nombre: 'Dona', cantidad: 1, disponible: true, tamanoNombre: 'Gigante' },
          { id: '9', nombre: 'Torta', cantidad: 1, disponible: true, tamanoNombre: null },
        ],
      } as ComboParteItem,
    ];
    const guardadas = partesParaGuardar(partes, [], [], ['Junior', 'Regular']);
    expect(guardadas[0].alternativas).toEqual([
      { productoId: '7', cantidad: 1, tamanoNombre: 'Junior' },
      { productoId: '9', cantidad: 1 },
    ]);
  });
});

function Contenedor({ inicial }: { inicial: AlternativaParteItem[] }) {
  const [alts, setAlts] = useState<AlternativaParteItem[]>(inicial);
  return <AlternativasParte principalId="5" alternativas={alts} productos={productos} tamanos={['Junior', 'Regular']} onCambiar={setAlts} />;
}

describe('Alternativas por tamaño: el cambio se refleja en la lista', () => {
  it('cambiar el selector actualiza la alternativa', () => {
    render(<Contenedor inicial={[{ id: '7', nombre: 'Empanada', cantidad: 1, disponible: true }]} />);
    fireEvent.change(screen.getByLabelText('Vale para Empanada'), { target: { value: 'Junior' } });
    expect((screen.getByLabelText('Vale para Empanada') as HTMLSelectElement).value).toBe('Junior');
  });
});

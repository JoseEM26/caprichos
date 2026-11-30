import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { ComandaTarjeta } from '../ComandaTarjeta';
import type { Comanda } from '../cocinaTipos';

const comanda = (lineas: any[]): Comanda => ({
  id: '1-1', pedidoId: '1', areaId: '1', areaNombre: 'Cocina', ticket: 'CP-1', codigo: 'CP-1', canal: 'CAJA', modalidad: 'RECOGER',
  minutos: 3, color: 'VERDE', creado_en: new Date().toISOString(), lineas, despejada: false,
});

describe('Combos visibles en cocina y despacho', () => {
  const lineas = [
    { id: 'a', nombre: 'Hamburguesa', cantidad: 1, opciones: [], personas: [], nota: null, combo: 'CAPRIKIDS', combo_nombre: 'CAPRIKIDS' },
    { id: 'b', nombre: 'Café', cantidad: 1, opciones: [], personas: [], nota: null },
  ];

  it('la parte de un combo lleva la insignia «Combo · NOMBRE» y la línea suelta no', () => {
    render(<ComandaTarjeta comanda={comanda(lineas)} onDespejar={() => {}} />);
    expect(within(screen.getByTestId('linea-a')).getByTestId('insignia-combo')).toHaveTextContent('Combo · CAPRIKIDS');
    expect(within(screen.getByTestId('linea-b')).queryByTestId('insignia-combo')).toBeNull();
  });

  it('también con el nombre en el campo combo (sin combo_nombre)', () => {
    render(<ComandaTarjeta comanda={comanda([{ ...lineas[0], combo_nombre: undefined }])} onDespejar={() => {}} />);
    expect(screen.getByTestId('insignia-combo')).toHaveTextContent('CAPRIKIDS');
  });
});

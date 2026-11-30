import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ComandaTarjeta } from '../ComandaTarjeta';
import type { Comanda } from '../cocinaTipos';

const comanda = (over: Partial<Comanda> = {}): Comanda => ({
  id: '7-1',
  pedidoId: '7',
  areaId: '1',
  areaNombre: 'Cocina',
  ticket: 'CP-7',
  codigo: 'CP-7',
  canal: 'WHATSAPP',
  modalidad: 'LLEVAR',
  cliente: 'Ana Quispe',
  mozo: 'Luis',
  numeroDia: 7,
  minutos: 3,
  color: 'VERDE',
  creado_en: new Date().toISOString(),
  lineas: [{ id: 'l1', nombre: 'Pizza', cantidad: 1, opciones: [], personas: [], nota: null }],
  despejada: false,
  ...over,
});

describe('Cabecera de la comanda de cocina', () => {
  it('muestra modalidad con aria-label, correlativo, nombre y código', () => {
    render(<ComandaTarjeta comanda={comanda()} onDespejar={() => {}} />);
    expect(screen.getByLabelText('Para llevar')).toBeInTheDocument();
    expect(screen.getByTestId('correlativo')).toHaveTextContent('#7');
    expect(screen.getByTestId('comanda-cliente')).toHaveTextContent('Ana Quispe');
    expect(screen.getByTestId('comanda-codigo')).toHaveTextContent('CP-7');
  });

  it('no muestra el canal ni el mozo', () => {
    render(<ComandaTarjeta comanda={comanda()} onDespejar={() => {}} />);
    expect(screen.queryByText(/WHATSAPP/i)).toBeNull();
    expect(screen.queryByText(/mozo Luis/i)).toBeNull();
  });

  it('botón final dice «Listo todo»', () => {
    render(<ComandaTarjeta comanda={comanda()} onDespejar={() => {}} />);
    expect(screen.getByRole('button', { name: 'Listo todo' })).toBeInTheDocument();
  });

  it('franja morada con los combos del pedido, sin repetir', () => {
    const lineas = [
      { id: 'a', nombre: 'Hamburguesa', cantidad: 1, opciones: [], personas: [], nota: null, combo_nombre: 'CAPRIKIDS' },
      { id: 'b', nombre: 'Papas', cantidad: 1, opciones: [], personas: [], nota: null, combo_nombre: 'CAPRIKIDS' },
      { id: 'c', nombre: 'Café', cantidad: 1, opciones: [], personas: [], nota: null },
    ];
    render(<ComandaTarjeta comanda={comanda({ lineas })} onDespejar={() => {}} />);
    expect(screen.getByTestId('aviso-combo')).toHaveTextContent('Incluye combo: CAPRIKIDS');
  });

  it('sin combos no hay franja', () => {
    render(<ComandaTarjeta comanda={comanda()} onDespejar={() => {}} />);
    expect(screen.queryByTestId('aviso-combo')).toBeNull();
  });
});

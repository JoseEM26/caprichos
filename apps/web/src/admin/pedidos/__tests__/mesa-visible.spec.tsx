import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TarjetaPedidoCaja } from '../TarjetaPedidoCaja';
import { etiquetaMesa } from '../InsigniaMesa';
import type { Pedido } from '../pedidosApi';

const base = {
  id: '1', codigo: 'CP-0001', canal: 'CARTA', modalidad: 'MESA', estado: 'COLA', total: 25,
  cliente_nombre: 'Lucía Pérez', pago_estado: 'PENDIENTE', creado_en: '2026-11-07T15:00:00Z',
  lineas: [{ cantidad: 2, nombre: 'Carrot cake' }],
} as unknown as Pedido;

const pintar = (p: Partial<Pedido>) =>
  render(
    <TarjetaPedidoCaja pedido={{ ...base, ...p } as Pedido} seleccionado={false} resaltado={false}
      cajaCerradaEspera={false} cambioCobroPendiente={false} alSeleccionar={vi.fn()} ahora={Date.parse('2026-11-07T15:12:00Z')} />,
  );

describe('mesa siempre visible en la tarjeta', () => {
  it('nombre muy largo y «Mesa 12 - Terraza»: la mesa va completa en la cabecera; el nombre del cliente va entero', () => {
    const largo = 'María de los Ángeles Fernández de la Cruz y Sotomayor Villanueva';
    pintar({ mesa_nombre: 'Mesa 12 - Terraza', cliente_nombre: largo });
    const mesa = screen.getByTestId('comanda-mesa');
    expect(mesa).toHaveTextContent('Mesa 12 - terraza');
    expect(mesa).toHaveAttribute('aria-label', 'Mesa 12 - terraza');
    expect(screen.getByTestId('comanda-cliente')).toHaveTextContent(largo);
    expect(screen.getByRole('button', { name: new RegExp(`MESA 12 - TERRAZA.*${largo}`) })).toBeInTheDocument();
  });

  it('mesas unidas: se muestran todas', () => {
    pintar({ mesa_nombre: 'Mesa 4 + 5 + 6' });
    expect(screen.getByTestId('comanda-mesa')).toHaveTextContent('Mesa 4 + 5 + 6');
  });

  it('«En espera de mesa» visible completo', () => {
    pintar({ modalidad: 'COMER_LOCAL', mesa_nombre: 'En espera de mesa' });
    expect(screen.getByTestId('comanda-mesa')).toHaveTextContent('En espera de mesa');
  });

  it('pedidos sin mesa no renderizan el bloque', () => {
    pintar({ modalidad: 'DELIVERY', mesa_nombre: null });
    expect(screen.queryByTestId('comanda-mesa')).toBeNull();
  });

  it('etiquetaMesa separa número y resto', () => {
    expect(etiquetaMesa('4')).toMatchObject({ principal: 'MESA 4', resto: null });
    expect(etiquetaMesa('Mesa 12 - Terraza')).toMatchObject({ principal: 'MESA 12', resto: 'TERRAZA' });
  });
});

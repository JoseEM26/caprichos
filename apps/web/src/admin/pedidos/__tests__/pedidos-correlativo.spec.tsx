import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TarjetaPedidoCaja } from '../TarjetaPedidoCaja';
import { TablaCaja } from '../TablaCaja';
import { COLUMNAS_POR_DEFECTO, fechaSiNoEsHoy, normalizarColumnas } from '../columnasCaja';
import type { Pedido } from '../pedidosApi';

const base = {
  id: '1', codigo: 'CP-0012', canal: 'CARTA', modalidad: 'LLEVAR', estado: 'COLA', total: 25,
  cliente_nombre: 'Ana Prueba', pago_estado: 'PENDIENTE', creado_en: '2026-11-29T15:00:00Z',
  numero_dia: 12, lineas: [{ cantidad: 2, nombre: 'Carrot cake' }],
} as unknown as Pedido;

const ahora = Date.parse('2026-11-29T16:00:00Z');

const tarjeta = (p: Partial<Pedido> = {}) =>
  render(
    <TarjetaPedidoCaja pedido={{ ...base, ...p } as Pedido} seleccionado={false} resaltado={false}
      cajaCerradaEspera={false} cambioCobroPendiente={false} alSeleccionar={vi.fn()} ahora={ahora} />,
  );

describe('Tarjeta: correlativo del día primero', () => {
  it('muestra #12, el nombre, el código y el ícono de modalidad', () => {
    tarjeta();
    expect(screen.getByTestId('correlativo')).toHaveTextContent('#12');
    expect(screen.getByTestId('comanda-cliente')).toHaveTextContent('Ana Prueba');
    expect(screen.getByTestId('comanda-codigo')).toHaveTextContent('CP-0012');
    expect(screen.getByTestId('cabecera-modalidad')).toHaveAttribute('aria-label', 'Para llevar');
  });

  it('orden: ícono de modalidad, luego correlativo, luego nombre', () => {
    tarjeta();
    const ico = screen.getByTestId('cabecera-modalidad');
    const num = screen.getByTestId('correlativo');
    const nombre = screen.getByTestId('comanda-cliente');
    expect(ico.compareDocumentPosition(num) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(num.compareDocumentPosition(nombre) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('un pedido de otro día lleva su fecha corta junto al correlativo; uno de hoy, no', () => {
    const { unmount } = tarjeta({ creado_en: '2026-11-20T15:00:00Z' });
    expect(screen.getByText('20 nov')).toBeInTheDocument();
    unmount();
    tarjeta();
    expect(document.querySelector('.cpd-fecha')).toBeNull();
  });

  it('fechaSiNoEsHoy usa el día de Lima y no marca pedidos sin fecha', () => {
    const hoy = new Date('2026-11-29T16:00:00Z');
    expect(fechaSiNoEsHoy('2026-11-29T15:00:00Z', hoy)).toBeNull();
    expect(fechaSiNoEsHoy('2026-11-28T15:00:00Z', hoy)).toBe('28 nov');
    expect(fechaSiNoEsHoy(null, hoy)).toBeNull();
  });
});

describe('Tabla de Caja: columna de correlativo', () => {
  it('la columna «# Correlativo» es la primera y muestra #12', () => {
    render(<TablaCaja filas={[base]} todas={[base]} columnas={COLUMNAS_POR_DEFECTO} alVerDetalle={vi.fn()} />);
    expect(screen.getAllByRole('columnheader')[0]).toHaveTextContent('# Correlativo');
    expect(screen.getByText('#12')).toBeInTheDocument();
    expect(COLUMNAS_POR_DEFECTO[0]).toBe('numero');
  });

  it('preferencias guardadas antes (sin la columna nueva) siguen válidas tal cual', () => {
    expect(normalizarColumnas(['codigo', 'total'])).toEqual(['codigo', 'total']);
    expect(normalizarColumnas(['numero', 'total'])).toEqual(['numero', 'total']);
  });
});

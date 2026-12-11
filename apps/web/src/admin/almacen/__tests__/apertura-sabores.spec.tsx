import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AperturaDiaView } from '../AperturaDiaView';
import { AvisoAperturaHoy } from '../AvisoAperturaHoy';
import { almacenApi, productoPendienteApertura } from '../almacenApi';
import * as sesionModulo from '../../../comun/sesion';

/** Total de la fila de un producto (la columna «Total»), buscando la fila por su nombre. */
function totalDe(nombre: string): string | null {
  const fila = screen.getAllByTestId('apertura-fila').find((f) => f.querySelector('.ap-nombre')?.textContent === nombre);
  return fila?.querySelector('.ap-total')?.textContent ?? null;
}

/** Dona con sabores: Chocolate ya contado (5), Vainilla pendiente (saldo 4). */
const DONA = {
  productoId: 'd1',
  nombre: 'DONA',
  areaNombre: 'Cocina',
  saldo: 9, quedaronAyer: 9, producidoHoy: 0,
  aperturaHoy: false,
  aperturaCantidad: null,
  sabores: [
    { saborId: 's1', nombre: 'Chocolate', saldo: 5, quedaronAyer: 5, producidoHoy: 0, aperturaHoy: true, aperturaCantidad: 5 },
    { saborId: 's2', nombre: 'Vainilla', saldo: 4, quedaronAyer: 4, producidoHoy: 0, aperturaHoy: false, aperturaCantidad: null },
  ],
};
const GALLETA = { productoId: 'g1', nombre: 'GALLETA AVENA', areaNombre: null, saldo: 6, quedaronAyer: 6, producidoHoy: 0, aperturaHoy: true, aperturaCantidad: 6 };
const TORTA = { productoId: 't1', nombre: 'TORTA', areaNombre: null, saldo: 3, quedaronAyer: 3, producidoHoy: 0, aperturaHoy: false, aperturaCantidad: null };

function sesionCon(permisos: string[]) {
  vi.spyOn(sesionModulo, 'useSesion').mockReturnValue({
    usuario: { partyId: '1', nombres: 'Ana', rol: 'COCINA' },
    tiene: (p: string) => permisos.includes(p),
  } as any);
}

describe('Apertura del día por sabor', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sesionCon(['almacen/apertura']);
  });

  function cargarCon(productos: any[]) {
    vi.spyOn(almacenApi, 'obtenerApertura').mockResolvedValue({ fecha: '2026-11-05', productos });
  }

  it('un producto con sabores se muestra como grupo con una fila por sabor, su apertura y el total', async () => {
    cargarCon([DONA, GALLETA]);
    render(<AperturaDiaView />);
    expect(await screen.findByText('DONA')).toBeInTheDocument();
    expect(screen.getByText('2 sabores')).toBeInTheDocument();
    expect(screen.getAllByTestId('apertura-sabor')).toHaveLength(2);
    expect(screen.getByLabelText('Quedaron de ayer DONA · Chocolate')).toHaveValue(5);
    expect(screen.getByLabelText('Quedaron de ayer DONA · Vainilla')).toHaveValue(4);
    expect(screen.getByText('Guardado: 5')).toBeInTheDocument();
    // la fila del producto muestra «Falta contar» con cuántos sabores faltan
    expect(screen.getByText('1 de 2 sabores')).toBeInTheDocument();
    // el producto sin sabores sigue igual
    expect(screen.getByLabelText('Quedaron de ayer GALLETA AVENA')).toHaveValue(6);
    expect(screen.getByText(/faltan 1 por contar/)).toBeInTheDocument();
  });

  it('el total del producto es la suma de lo que hay ahora por sabor y se actualiza al editar', async () => {
    cargarCon([DONA]);
    render(<AperturaDiaView />);
    await screen.findByText('DONA');
    expect(totalDe('DONA')).toBe('9');

    fireEvent.change(screen.getByLabelText('Quedaron de ayer DONA · Chocolate'), { target: { value: '7' } });
    expect(totalDe('DONA')).toBe('11');
  });

  it('los − y + de cada sabor ajustan solo ese sabor', async () => {
    cargarCon([DONA]);
    render(<AperturaDiaView />);
    await screen.findByText('DONA');
    fireEvent.click(screen.getByRole('button', { name: 'Sumar uno a DONA · Vainilla' }));
    expect(screen.getByLabelText('Quedaron de ayer DONA · Vainilla')).toHaveValue(5);
    expect(screen.getByLabelText('Quedaron de ayer DONA · Chocolate')).toHaveValue(5);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar uno de DONA · Chocolate' }));
    expect(screen.getByLabelText('Quedaron de ayer DONA · Chocolate')).toHaveValue(4);
  });

  it('envía con saborId a los sabores y sin saborId a los demás, solo lo pendiente o cambiado', async () => {
    cargarCon([DONA, GALLETA, TORTA]);
    const registrar = vi.spyOn(almacenApi, 'registrarApertura').mockResolvedValue({ ok: true, registrados: 2 });
    render(<AperturaDiaView />);
    await screen.findByText('DONA');

    // Chocolate ya está contado y no cambió: no viaja. Vainilla falta. La galleta ya está contada. La torta falta.
    fireEvent.click(screen.getByRole('button', { name: 'Guardar apertura (2)' }));
    await waitFor(() =>
      expect(registrar).toHaveBeenCalledWith([
        { productoId: 'd1', saborId: 's2', cantidad: 4, produccion: 0 },
        { productoId: 't1', cantidad: 3, produccion: 0 },
      ]),
    );
  });

  it('bajar un sabor pide confirmación Sí/No con el nombre del sabor y su motivo', async () => {
    cargarCon([DONA]);
    const registrar = vi.spyOn(almacenApi, 'registrarApertura').mockResolvedValue({ ok: true, registrados: 2, mermas: 1 });
    render(<AperturaDiaView />);
    await screen.findByText('DONA');
    fireEvent.change(screen.getByLabelText('Quedaron de ayer DONA · Chocolate'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar apertura (2)' }));

    expect(await screen.findByLabelText('Motivo de la merma de DONA · Chocolate')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'No, revisar' }));
    expect(registrar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar apertura (2)' }));
    fireEvent.change(screen.getByLabelText('Motivo de la merma de DONA · Chocolate'), { target: { value: 'SE_CAYO' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Sí, registrar merma y guardar' }));
    await waitFor(() =>
      expect(registrar).toHaveBeenCalledWith([
        { productoId: 'd1', saborId: 's1', cantidad: 1, produccion: 0, saldoEsperado: 5, motivo: 'SE_CAYO' },
        { productoId: 'd1', saborId: 's2', cantidad: 4, produccion: 0 },
      ]),
    );
  });

  it('un número no válido en un sabor bloquea el guardado', async () => {
    cargarCon([DONA]);
    const registrar = vi.spyOn(almacenApi, 'registrarApertura');
    render(<AperturaDiaView />);
    await screen.findByText('DONA');
    fireEvent.change(screen.getByLabelText('Quedaron de ayer DONA · Vainilla'), { target: { value: '' } });
    expect(screen.getByText('Escribe un número entero de 0 o más.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Guardar apertura/ })).toBeDisabled();
    expect(registrar).not.toHaveBeenCalled();
  });

  it('galleta sin sabores: una sola fila con su nombre como título, separada de las donas', async () => {
    cargarCon([DONA, { ...GALLETA, nombre: 'GALLETA CHOCO CHIPS', sabores: [] }]);
    render(<AperturaDiaView />);
    expect(await screen.findByText('GALLETA CHOCO CHIPS')).toBeInTheDocument();
    expect(screen.getAllByTestId('apertura-fila')).toHaveLength(2);
    expect(screen.getAllByTestId('apertura-sabor')).toHaveLength(2);
    expect(screen.getByLabelText('Quedaron de ayer GALLETA CHOCO CHIPS')).toHaveValue(6);
    // solo la dona se cuenta por sabor; la galleta no lleva esa etiqueta
    expect(screen.getByText('2 sabores')).toBeInTheDocument();
  });

  it('un producto con la lista de sabores vacía se cuenta como producto normal', async () => {
    cargarCon([{ ...TORTA, sabores: [] }]);
    render(<AperturaDiaView />);
    expect(await screen.findByLabelText('Quedaron de ayer TORTA')).toHaveValue(3);
    expect(screen.queryByTestId('apertura-sabor')).toBeNull();
    expect(screen.queryByText(/sabores$/)).toBeNull();
  });

  it('el aviso del banner cuenta un producto con sabores si algún sabor no tiene apertura hoy', async () => {
    cargarCon([DONA, GALLETA]);
    render(
      <MemoryRouter>
        <AvisoAperturaHoy />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Falta el conteo de apertura de hoy (1 producto)')).toBeInTheDocument();
  });

  it('el banner no cuenta un producto con sabores si todos sus sabores ya están contados', async () => {
    cargarCon([{ ...DONA, aperturaHoy: false, sabores: DONA.sabores.map((s) => ({ ...s, aperturaHoy: true })) }]);
    render(
      <MemoryRouter>
        <AvisoAperturaHoy />
      </MemoryRouter>,
    );
    await waitFor(() => expect(almacenApi.obtenerApertura).toHaveBeenCalled());
    expect(screen.queryByTestId('aviso-apertura-hoy')).toBeNull();
  });

  it('productoPendienteApertura: con sabores decide por sabor; sin sabores, por el producto', () => {
    expect(productoPendienteApertura(DONA)).toBe(true);
    expect(productoPendienteApertura({ ...DONA, sabores: DONA.sabores.map((s) => ({ ...s, aperturaHoy: true })) })).toBe(false);
    expect(productoPendienteApertura(GALLETA)).toBe(false);
    expect(productoPendienteApertura(TORTA)).toBe(true);
  });
});

describe('Apertura del día con stock compartido entre sabores', () => {
  it('el producto sale como UNA fila sin desglose por sabores', async () => {
    vi.restoreAllMocks();
    vi.spyOn(sesionModulo, 'useSesion').mockReturnValue({ usuario: { partyId: '1', nombres: 'Ana', rol: 'COCINA' }, tiene: () => true } as any);
    vi.spyOn(almacenApi, 'obtenerApertura').mockResolvedValue({
      fecha: '2026-12-11',
      productos: [{ productoId: 'c14', nombre: 'CROISSANT', areaNombre: null, saldo: 10, quedaronAyer: 10, producidoHoy: 0, aperturaHoy: false, aperturaCantidad: null, sabores: [] }],
    });
    render(<AperturaDiaView />);
    expect(await screen.findByText('CROISSANT')).toBeInTheDocument();
    expect(screen.getAllByTestId('apertura-fila')).toHaveLength(1);
    expect(screen.getByLabelText('Quedaron de ayer CROISSANT')).toHaveValue(10);
    expect(screen.queryByText(/\d+ sabores/)).not.toBeInTheDocument();
  });
});

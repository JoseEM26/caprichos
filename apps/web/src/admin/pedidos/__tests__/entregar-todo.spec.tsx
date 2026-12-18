import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TarjetaCuentaCaja } from '../TarjetaCuentaCaja';
import { accionDePedido, entregablesEnLote, textoResultadoLote, useAccionesCaja } from '../accionesCaja';
import { pedidosApi, type Pedido } from '../pedidosApi';
import { agruparCuentas } from '../agruparCuentas';
import * as sesionModulo from '../../../comun/sesion';

const ahora = new Date().toISOString();
const ped = (n: number, extra: Partial<Pedido> = {}) =>
  ({
    id: String(n), codigo: `CP-${String(n).padStart(3, '0')}`, canal: 'CAJA', modalidad: 'MESA', estado: 'LISTO',
    pago_estado: 'PAGADO', total: 20, subtotal: 20, descuento: 0, cliente_nombre: 'Ana', mesa_nombre: 'Mesa 4', creado_en: ahora,
    pedido_origen: n === 1 ? null : { id: '1', codigo: 'CP-001' }, lineas: [{ id: `l${n}`, nombre: 'Café', cantidad: 1, precio_unit: 20, subtotal: 20 }], ...extra,
  }) as unknown as Pedido;

const todo = () => true;
const accionDe = (p: Pedido) => accionDePedido(p, todo);

function tarjeta(pedidos: Pedido[], alEntregarTodo = vi.fn(async (_lista: Pedido[]) => {})) {
  const cuenta = agruparCuentas(pedidos, pedidos, (p) => String(p.pedido_origen?.id ?? p.id))[0];
  render(
    <MemoryRouter>
      <TarjetaCuentaCaja
        cuenta={cuenta}
        seleccionadoId={null}
        resaltados={new Set()}
        alSeleccionar={() => {}}
        accionDe={accionDe}
        alEntregarTodo={alEntregarTodo}
      />
    </MemoryRouter>,
  );
  return alEntregarTodo;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ENTREGAR TODO en la tarjeta de cuenta', () => {
  it('aparece con 2 pedidos LISTO y entrega exactamente esos dos', async () => {
    const alEntregarTodo = tarjeta([ped(1), ped(2), ped(3, { estado: 'PREPARANDO' })]);
    const boton = screen.getByTestId('entregar-todo');
    expect(boton.textContent).toBe('ENTREGAR TODO');
    fireEvent.click(boton);
    await waitFor(() => expect(alEntregarTodo).toHaveBeenCalledTimes(1));
    const enviados = alEntregarTodo.mock.calls[0]?.[0] ?? [];
    expect(enviados.map((p: Pedido) => p.id)).toEqual(['1', '2']);
  });

  it('no aparece con un solo LISTO', () => {
    tarjeta([ped(1), ped(2, { estado: 'PREPARANDO' })]);
    expect(screen.queryByTestId('entregar-todo')).toBeNull();
  });

  it('no aparece sin ningún LISTO', () => {
    tarjeta([ped(1, { estado: 'COLA' }), ped(2, { estado: 'PREPARANDO' })]);
    expect(screen.queryByTestId('entregar-todo')).toBeNull();
  });

  it('no cuenta los delivery LISTO (salen con repartidor)', () => {
    expect(entregablesEnLote([ped(1, { modalidad: 'DELIVERY' }), ped(2)], todo).map((p) => p.id)).toEqual(['2']);
  });
});

describe('ENTREGAR TODO: llamada y aviso', () => {
  it('llama al endpoint con los ids y muestra el aviso con los que no se pudieron', async () => {
    const llamada = vi.spyOn(pedidosApi, 'entregarLote').mockResolvedValue({
      entregados: ['1', '2'],
      omitidos: [{ id: '3', codigo: 'CP-003', motivo: 'Cobro pendiente: cóbralo antes de entregar' }],
    });
    vi.spyOn(sesionModulo, 'useSesion').mockReturnValue({ usuario: { partyId: '1', rol: 'ADMIN' }, tiene: todo } as any);
    function Harness({ pedidos }: { pedidos: Pedido[] }) {
      const { entregarTodo, dialogos } = useAccionesCaja({ alActualizar: vi.fn(), abrirDetalle: vi.fn() });
      return (
        <>
          {dialogos}
          <button onClick={() => void entregarTodo(pedidos)}>lanzar</button>
        </>
      );
    }
    render(<Harness pedidos={[ped(1), ped(2), ped(3)]} />);
    fireEvent.click(screen.getByText('lanzar'));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Entregados 2 de 3; CP-003 no se pudo: Cobro pendiente: cóbralo antes de entregar.',
    );
    expect(llamada).toHaveBeenCalledWith(['1', '2', '3']);
  });

  it('el texto del aviso sin omitidos', () => {
    expect(textoResultadoLote({ entregados: ['1', '2'], omitidos: [] }, 2)).toBe('Entregados 2 de 2.');
  });
});

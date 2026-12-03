import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PanelVerificarCobro, ResumenPorVerificar } from '../PanelVerificarCobro';
import { verificarCobroApi, type CobroPorVerificar } from '../../repartos/cambioCobroApi';

const fila = (extra: Partial<CobroPorVerificar> = {}): CobroPorVerificar => ({
  id: '5', pedidoId: '70', codigo: 'CP-70', cliente: 'Ana', repartidor: 'Luis Ruiz', medio: 'TARJETA', monto: 40, motivo: 'TARJETA', sinCaptura: false,
  creadoEn: '2026-12-02T20:00:00Z', enCaja: true, liquidado: true, ...extra,
});

describe('Banda «VERIFICAR COBRO» de Caja', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('no pinta nada sin alertas', () => {
    const { container } = render(<PanelVerificarCobro pendientes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('muestra pedido, repartidor, medio declarado, monto y si falta la captura, con los 3 botones', () => {
    render(<PanelVerificarCobro pendientes={[fila(), fila({ id: '6', codigo: 'CP-71', medio: 'YAPE', monto: 25, motivo: 'DIGITAL_SIN_CAPTURA', sinCaptura: true })]} />);
    expect(screen.getByText('VERIFICAR COBRO (2)')).toBeInTheDocument();
    const filas = screen.getAllByTestId('verificar-cobro-fila');
    expect(filas[0]).toHaveTextContent('CP-70');
    expect(filas[0]).toHaveTextContent('Luis Ruiz');
    expect(filas[0]).toHaveTextContent('S/ 40.00');
    expect(filas[0]).not.toHaveTextContent('Falta la captura');
    expect(filas[1]).toHaveTextContent('Falta la captura');
    for (const b of ['Confirmar', 'Corregir medio', 'Rechazar']) expect(filas[0]).toHaveTextContent(b);
  });

  it('CONFIRMAR exige la nota (n.º de lote u operación) y la envía', async () => {
    const resolver = vi.spyOn(verificarCobroApi, 'resolver').mockResolvedValue({ ok: true, estado: 'CONFIRMADO' });
    const alResolver = vi.fn();
    render(<PanelVerificarCobro pendientes={[fila()]} alResolver={alResolver} />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(screen.getByTestId('enviar-verificacion')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nota'), { target: { value: 'Lote 4471' } });
    fireEvent.click(screen.getByTestId('enviar-verificacion'));
    await waitFor(() => expect(resolver).toHaveBeenCalledWith('5', { accion: 'CONFIRMAR', nota: 'Lote 4471' }));
    await waitFor(() => expect(alResolver).toHaveBeenCalled());
  });

  it('CORREGIR pide el medio real (distinto del declarado)', async () => {
    const resolver = vi.spyOn(verificarCobroApi, 'resolver').mockResolvedValue({ ok: true, estado: 'CORREGIDO' });
    render(<PanelVerificarCobro pendientes={[fila()]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Corregir medio' }));
    expect(screen.getByTestId('enviar-verificacion')).toBeDisabled();
    expect(screen.queryByRole('option', { name: 'Tarjeta' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Medio real'), { target: { value: 'YAPE' } });
    fireEvent.click(screen.getByTestId('enviar-verificacion'));
    await waitFor(() => expect(resolver).toHaveBeenCalledWith('5', { accion: 'CORREGIR', medioReal: 'YAPE' }));
  });

  it('RECHAZAR avisa que vuelve a efectivo y se envía sin nota', async () => {
    const resolver = vi.spyOn(verificarCobroApi, 'resolver').mockResolvedValue({ ok: true, estado: 'RECHAZADO' });
    render(<PanelVerificarCobro pendientes={[fila()]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('vuelve a Efectivo');
    fireEvent.click(screen.getByTestId('enviar-verificacion'));
    await waitFor(() => expect(resolver).toHaveBeenCalledWith('5', { accion: 'RECHAZAR' }));
  });

  it('un error del servidor se muestra y no cierra el modal', async () => {
    vi.spyOn(verificarCobroApi, 'resolver').mockRejectedValue(new Error('Esta alerta ya fue resuelta'));
    render(<PanelVerificarCobro pendientes={[fila()]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }));
    fireEvent.click(screen.getByTestId('enviar-verificacion'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta alerta ya fue resuelta');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('Banda: comprensión', () => {
  it('explica el motivo por fila, la antigüedad y la consecuencia antes de confirmar', () => {
    const hace = new Date(Date.now() - 5 * 3600_000).toISOString();
    render(<PanelVerificarCobro pendientes={[fila({ creadoEn: hace }), fila({ id: '6', medio: 'YAPE', motivo: 'DIGITAL_SIN_CAPTURA', sinCaptura: true })]} />);
    const m = screen.getAllByTestId('verificar-motivo');
    expect(m[0]).toHaveTextContent('Pagó con tarjeta: compáralo con el voucher del POS');
    expect(m[1]).toHaveTextContent('Dijo Yape pero no hay captura');
    expect(screen.getAllByTestId('verificar-antiguedad')[0]).toHaveTextContent('Hace 5 h');
    fireEvent.click(screen.getAllByRole('button', { name: 'Rechazar' })[0]);
    expect(screen.getByTestId('consecuencia')).toHaveTextContent('el repartidor lo debe entregar');
  });
  it('estado vacío amable solo si se pide', () => {
    render(<PanelVerificarCobro pendientes={[]} conVacio />);
    expect(screen.getByTestId('verificar-cobro-vacio')).toHaveTextContent('No hay cobros por verificar');
  });
});

describe('Cierre: «Por verificar» por medio', () => {
  it('muestra cuánto de cada medio está por verificar', () => {
    render(<ResumenPorVerificar porVerificar={{ yape: 25, plin: 0, transferencia: 0, tarjeta: 40, total: 65 }} />);
    const r = screen.getByTestId('resumen-por-verificar');
    expect(r).toHaveTextContent('Por verificar: S/ 65.00');
    expect(r).toHaveTextContent('Yape S/ 25.00');
    expect(r).toHaveTextContent('Tarjeta S/ 40.00');
    expect(r).not.toHaveTextContent('Plin');
  });
  it('la ayuda (?) explica que el cierre ya lo cuenta y conviene resolverlo antes de cerrar', () => {
    render(<ResumenPorVerificar porVerificar={{ yape: 25, plin: 0, transferencia: 0, tarjeta: 0, total: 25 }} />);
    expect(screen.queryByTestId('ayuda-por-verificar')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Qué significa/ }));
    expect(screen.getByTestId('ayuda-por-verificar')).toHaveTextContent('antes de cerrar');
  });
  it('sin pendientes no pinta nada', () => {
    const { container } = render(<ResumenPorVerificar porVerificar={{ yape: 0, plin: 0, transferencia: 0, tarjeta: 0, total: 0 }} />);
    expect(container).toBeEmptyDOMElement();
  });
});

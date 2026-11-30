import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ModalRegalo } from '../ModalRegalo';

const productos = [
  { id: '10', nombre: 'Donas' },
  { id: '20', nombre: 'Frappé' },
  { id: '21', nombre: 'Cappuccino' },
];

function abrir(onGuardar = vi.fn().mockResolvedValue(undefined)) {
  render(<ModalRegalo abierto ofertaAEditar={null} productosDisponibles={productos} categorias={[]} onCerrar={() => {}} onGuardar={onGuardar} />);
  return onGuardar;
}

describe('ModalRegalo (Regalo por compra)', () => {
  it('no guarda sin condición de compra y dice qué falta', () => {
    const onGuardar = abrir();
    fireEvent.change(screen.getByLabelText(/Nombre de la promoción/), { target: { value: 'Regalo de donas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Elige el producto que hay que comprar/);
    expect(onGuardar).not.toHaveBeenCalled();
  });

  it('exige al menos un producto de regalo', async () => {
    const onGuardar = abrir();
    fireEvent.change(screen.getByLabelText(/Nombre de la promoción/), { target: { value: 'Regalo de donas' } });
    fireEvent.change(screen.getByLabelText(/Producto que hay que comprar/), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText(/Cuántas unidades/), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    // Sin regalo: salta a la pestaña «¿Qué regalan?» con el aviso
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Elige al menos un producto o una categoría de regalo/));
    expect(screen.getByRole('tab', { name: /Qué regalan/ }).getAttribute('aria-selected')).toBe('true');
    expect(onGuardar).not.toHaveBeenCalled();
  });

  it('arma el payload con tipo REGALO, la condición, los regalos y el delivery gratis', async () => {
    const onGuardar = abrir();
    fireEvent.change(screen.getByLabelText(/Nombre de la promoción/), { target: { value: 'Compra 6 donas y llévate un frappé' } });
    fireEvent.change(screen.getByLabelText(/Producto que hay que comprar/), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText(/Cuántas unidades/), { target: { value: '6' } });
    fireEvent.click(screen.getByLabelText(/Incluye delivery gratis/));

    fireEvent.click(screen.getByRole('tab', { name: /Qué regalan/ }));
    fireEvent.click(screen.getByLabelText('Frappé'));
    fireEvent.click(screen.getByLabelText('Cappuccino'));

    fireEvent.click(screen.getByRole('tab', { name: /Vigencia y dónde/ }));
    fireEvent.change(screen.getByLabelText(/Hasta las/), { target: { value: '22:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    await waitFor(() => expect(onGuardar).toHaveBeenCalledTimes(1));
    expect(onGuardar.mock.calls[0][0]).toMatchObject({
      nombre: 'Compra 6 donas y llévate un frappé',
      tipo: 'REGALO',
      alcanceProductoId: '10',
      alcanceCategoriaIds: [],
      lleva: 6,
      compraMinima: null,
      regaloProductoIds: ['20', '21'],
      regaloCantidad: 1,
      incluyeEnvioGratis: true,
      horaHasta: '22:00',
      horaFin: '22:00',
      canales: ['CARTA', 'CAJA', 'MOZO', 'BOT'],
    });
  });

  it('con solo monto mínimo guarda sin producto ni unidades', async () => {
    const onGuardar = abrir();
    fireEvent.change(screen.getByLabelText(/Nombre de la promoción/), { target: { value: 'Regalo por S/ 60' } });
    fireEvent.click(screen.getByRole('button', { name: 'Solo un monto' }));
    fireEvent.change(screen.getByLabelText(/Compra mínima S\//), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('tab', { name: /Qué regalan/ }));
    fireEvent.click(screen.getByLabelText('Donas'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onGuardar).toHaveBeenCalled());
    expect(onGuardar.mock.calls[0][0]).toMatchObject({ tipo: 'REGALO', alcanceProductoId: null, lleva: null, compraMinima: 60, regaloProductoIds: ['10'] });
  });
});

describe('ModalRegalo: regalo por categoría', () => {
  const categoriasRegalo = [{ id: '5', nombre: 'Bebidas' }, { id: '6', nombre: 'Postres' }];

  function abrirConCategorias(onGuardar = vi.fn().mockResolvedValue(undefined)) {
    render(<ModalRegalo abierto ofertaAEditar={null} productosDisponibles={productos} categorias={categoriasRegalo} onCerrar={() => {}} onGuardar={onGuardar} />);
    return onGuardar;
  }
  function condicion() {
    fireEvent.change(screen.getByLabelText(/Nombre de la promoción/), { target: { value: 'Regalo de donas' } });
    fireEvent.change(screen.getByLabelText(/Producto que hay que comprar/), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText(/Cuántas unidades/), { target: { value: '6' } });
  }

  it('modo categoría arma el payload con regaloCategoriaIds y sin productos sueltos', async () => {
    const onGuardar = abrirConCategorias();
    condicion();
    fireEvent.click(screen.getByRole('tab', { name: /Qué regalan/ }));
    fireEvent.click(screen.getByRole('button', { name: /Productos específicos/ })); // apaga productos
    fireEvent.click(screen.getByRole('button', { name: /Una categoría/ }));
    fireEvent.click(screen.getByLabelText('Bebidas'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onGuardar).toHaveBeenCalledTimes(1));
    expect(onGuardar.mock.calls[0][0]).toMatchObject({ tipo: 'REGALO', regaloProductoIds: [], regaloCategoriaIds: ['5'] });
  });

  it('permite combinar productos sueltos con categorías', async () => {
    const onGuardar = abrirConCategorias();
    condicion();
    fireEvent.click(screen.getByRole('tab', { name: /Qué regalan/ }));
    fireEvent.click(screen.getByRole('button', { name: /Una categoría/ }));
    fireEvent.click(screen.getByLabelText('Frappé'));
    fireEvent.click(screen.getByLabelText('Postres'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onGuardar).toHaveBeenCalledTimes(1));
    expect(onGuardar.mock.calls[0][0]).toMatchObject({ regaloProductoIds: ['20'], regaloCategoriaIds: ['6'] });
  });

  it('exige al menos un producto o una categoría si se apagan los dos modos', async () => {
    const onGuardar = abrirConCategorias();
    condicion();
    fireEvent.click(screen.getByRole('tab', { name: /Qué regalan/ }));
    fireEvent.click(screen.getByRole('button', { name: /Productos específicos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Elige al menos un producto o una categoría de regalo/));
    expect(onGuardar).not.toHaveBeenCalled();
  });
});

describe('resumen de la oferta REGALO en la lista', () => {
  it('dice la compra, el regalo, el delivery gratis y la hora de fin', async () => {
    const { resumenRegalo } = await import('../regaloTextos');
    const txt = resumenRegalo({
      id: 'r1', tipo: 'REGALO', nombre: 'x', activo: true, creadoEn: '', lleva: 6, productoNombre: 'Donas', alcanceProductoId: '10',
      regaloProductos: [{ id: '20', nombre: 'Frappé' }, { id: '21', nombre: 'Cappuccino' }], regaloCantidad: 1, incluyeEnvioGratis: true, horaHasta: '22:00',
    } as any);
    expect(txt).toBe('Compra 6 × Donas → regalo: Frappé o Cappuccino · + delivery gratis · hasta 22:00');
  });
});

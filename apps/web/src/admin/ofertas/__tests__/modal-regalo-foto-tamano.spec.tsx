import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ModalRegalo } from '../ModalRegalo';
import { ofertasApi } from '../ofertasApi';

afterEach(() => vi.restoreAllMocks());

const productos = [
  {
    id: '10',
    nombre: 'Donas',
    tamanos: [
      { id: 't1', nombre: 'Unidad', precio: 4, valorId: '11', unidades: 1 },
      { id: 't2', nombre: 'Media docena', precio: 22, valorId: '12', unidades: 6 },
    ],
  },
  { id: '20', nombre: 'Frappé' },
];

function abrir(onGuardar = vi.fn().mockResolvedValue(undefined)) {
  render(<ModalRegalo abierto ofertaAEditar={null} productosDisponibles={productos} categorias={[]} onCerrar={() => {}} onGuardar={onGuardar} />);
  return onGuardar;
}

function condicion(producto = '10') {
  fireEvent.change(screen.getByLabelText(/Nombre de la promoción/), { target: { value: 'Regalo de donas' } });
  fireEvent.change(screen.getByLabelText(/Producto que hay que comprar/), { target: { value: producto } });
}

function regalo() {
  fireEvent.click(screen.getByRole('tab', { name: /Qué regalan/ }));
  fireEvent.click(screen.getByLabelText('Frappé'));
}

describe('ModalRegalo: foto', () => {
  it('sube la foto y el payload lleva su id; al quitarla va null', async () => {
    const sube = vi.spyOn(ofertasApi, 'subirFoto').mockResolvedValue({ id: '7', url: '/img/regalo.jpg' });
    const onGuardar = abrir();
    condicion();
    fireEvent.change(screen.getByLabelText(/Cuántas unidades/), { target: { value: '6' } });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [new File(['x'], 'f.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(screen.getByAltText('Vista previa').getAttribute('src')).toBe('/img/regalo.jpg'));
    expect(sube).toHaveBeenCalledTimes(1);
    regalo();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onGuardar).toHaveBeenCalledTimes(1));
    expect(onGuardar.mock.calls[0][0]).toMatchObject({ imagenArchivoId: '7' });
  });

  it('quitar la foto manda imagenArchivoId null', async () => {
    vi.spyOn(ofertasApi, 'subirFoto').mockResolvedValue({ id: '7', url: '/img/regalo.jpg' });
    const onGuardar = abrir();
    condicion();
    fireEvent.change(screen.getByLabelText(/Cuántas unidades/), { target: { value: '6' } });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [new File(['x'], 'f.jpg', { type: 'image/jpeg' })] } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Quitar foto' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Quitar foto' }));
    regalo();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onGuardar).toHaveBeenCalledTimes(1));
    expect(onGuardar.mock.calls[0][0]).toMatchObject({ imagenArchivoId: null });
  });
});

describe('ModalRegalo: presentación (tamaño)', () => {
  it('con tamaño elegido, la cantidad cuenta presentaciones y el payload lleva alcanceTamanoValorId', async () => {
    const onGuardar = abrir();
    condicion();
    fireEvent.change(screen.getByLabelText(/Presentación que hay que comprar/), { target: { value: '12' } });
    expect(screen.getByLabelText(/Cuántas presentaciones/)).toBeTruthy();
    expect(screen.getByText(/Ojo: 6 donas sueltas y 1 media docena no son lo mismo/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Cuántas presentaciones/), { target: { value: '1' } });
    regalo();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onGuardar).toHaveBeenCalledTimes(1));
    expect(onGuardar.mock.calls[0][0]).toMatchObject({ alcanceProductoId: '10', alcanceTamanoValorId: '12', lleva: 1, independiente: false });
  });

  it('sin tamaño (cualquier presentación) el payload manda alcanceTamanoValorId null', async () => {
    const onGuardar = abrir();
    condicion();
    fireEvent.change(screen.getByLabelText(/Cuántas unidades/), { target: { value: '6' } });
    regalo();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onGuardar).toHaveBeenCalledTimes(1));
    expect(onGuardar.mock.calls[0][0]).toMatchObject({ alcanceTamanoValorId: null });
  });

  it('cambiar de producto limpia la presentación', () => {
    abrir();
    condicion();
    fireEvent.change(screen.getByLabelText(/Presentación que hay que comprar/), { target: { value: '12' } });
    fireEvent.change(screen.getByLabelText(/Producto que hay que comprar/), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Producto que hay que comprar/), { target: { value: '10' } });
    expect((screen.getByLabelText(/Presentación que hay que comprar/) as HTMLSelectElement).value).toBe('');
  });
});

describe('ModalRegalo: promo independiente', () => {
  it('independiente sin producto no guarda y lo dice', () => {
    const onGuardar = abrir();
    fireEvent.change(screen.getByLabelText(/Nombre de la promoción/), { target: { value: 'Regalo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Categorías' }));
    fireEvent.click(screen.getByLabelText(/Promo independiente/));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    expect(screen.getByRole('alert').textContent).toMatch(/La promo independiente exige elegir el producto/);
    expect(onGuardar).not.toHaveBeenCalled();
  });

  it('con producto, el payload lleva independiente true', async () => {
    const onGuardar = abrir();
    condicion('20');
    fireEvent.change(screen.getByLabelText(/Cuántas unidades/), { target: { value: '2' } });
    fireEvent.click(screen.getByLabelText(/Promo independiente/));
    regalo();
    fireEvent.click(screen.getByLabelText('Donas'));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(onGuardar).toHaveBeenCalledTimes(1));
    expect(onGuardar.mock.calls[0][0]).toMatchObject({ independiente: true, alcanceProductoId: '20', alcanceTamanoValorId: null });
  });
});

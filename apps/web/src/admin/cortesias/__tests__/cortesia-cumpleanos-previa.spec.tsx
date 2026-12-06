import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModalCortesia } from '../ModalCortesia';
import { RegistrarCortesiaModal } from '../RegistrarCortesiaModal';

const { cumpleanosPrevia } = vi.hoisted(() => ({ cumpleanosPrevia: vi.fn() }));
vi.mock('../cortesiasApi', async (orig) => ({ ...(await orig<any>()), cortesiasApi: { cumpleanosPrevia, registrarSeparada: vi.fn() } }));
const producto = { id: '1', nombre: 'Frappe', controlaStock: false, tamanos: [], sabores: [], categoria: { nombre: 'FRAPPES' } };
vi.mock('../../catalogo/catalogoApi', () => ({ catalogoApi: { listarProductos: vi.fn(async () => [producto]) } }));
vi.mock('../SelectorProductoCortesia', () => ({
  productoAgotado: () => false,
  SelectorProductoCortesia: ({ productos, alElegir }: any) =>
    productos.map((p: any) => (
      <button key={p.id} type="button" onClick={() => alElegir(p)}>
        elegir producto
      </button>
    )),
}));
vi.mock('../SelectorPedidoCortesia', () => ({
  SelectorPedidoCortesia: ({ alElegir }: any) => (
    <button type="button" onClick={() => alElegir({ id: '55', codigo: 'CP-55' })}>
      elegir pedido
    </button>
  ),
}));

const elegirCumpleanos = () => fireEvent.click(screen.getByLabelText('Cumpleaños'));
const nota = () => screen.queryByRole('status');

beforeEach(() => {
  cumpleanosPrevia.mockReset();
});

describe('aviso de cumpleaños repetido en ModalCortesia', () => {
  it('con cumpleaños ya dado este año muestra la nota con el día y deja confirmar', async () => {
    cumpleanosPrevia.mockResolvedValue({ yaRecibio: true, fecha: '2026-03-10' });
    const alConfirmar = vi.fn(async () => {});
    render(<ModalCortesia titulo="Dar como cortesía: Frappe" pedidoId="12" alConfirmar={alConfirmar} alCerrar={() => {}} />);
    elegirCumpleanos();
    await waitFor(() => expect(nota()?.textContent).toContain('(10/03)'));
    expect(cumpleanosPrevia).toHaveBeenCalledWith('12');
    expect(nota()?.textContent).toContain('Puedes darla igual.');
    const boton = screen.getByRole('button', { name: 'Dar cortesía' }) as HTMLButtonElement;
    expect(boton.disabled).toBe(false);
  });

  it('sin cumpleaños previo no muestra nada', async () => {
    cumpleanosPrevia.mockResolvedValue({ yaRecibio: false, fecha: null });
    render(<ModalCortesia titulo="Dar como cortesía: Frappe" pedidoId="12" alConfirmar={vi.fn(async () => {})} alCerrar={() => {}} />);
    elegirCumpleanos();
    await waitFor(() => expect(cumpleanosPrevia).toHaveBeenCalled());
    expect(nota()).toBeNull();
  });

  it('otro motivo no consulta el endpoint', () => {
    render(<ModalCortesia titulo="Dar como cortesía: Frappe" pedidoId="12" alConfirmar={vi.fn(async () => {})} alCerrar={() => {}} />);
    fireEvent.click(screen.getByLabelText('Prueba'));
    expect(cumpleanosPrevia).not.toHaveBeenCalled();
  });

  it('si la consulta falla no muestra nada y no bloquea', async () => {
    cumpleanosPrevia.mockRejectedValue(new Error('red'));
    render(<ModalCortesia titulo="Dar como cortesía: Frappe" pedidoId="12" alConfirmar={vi.fn(async () => {})} alCerrar={() => {}} />);
    elegirCumpleanos();
    await waitFor(() => expect(cumpleanosPrevia).toHaveBeenCalled());
    expect(nota()).toBeNull();
  });
});

describe('aviso de cumpleaños repetido en RegistrarCortesiaModal', () => {
  it('tras elegir el pedido con motivo Cumpleaños consulta y muestra la nota', async () => {
    cumpleanosPrevia.mockResolvedValue({ yaRecibio: true, fecha: '2026-03-10' });
    render(<RegistrarCortesiaModal alCerrar={() => {}} alRegistrar={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: 'elegir producto' }));
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    elegirCumpleanos();
    fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
    // Paso 3: pedido
    fireEvent.click(screen.getByRole('button', { name: 'elegir pedido' }));
    await waitFor(() => expect(nota()?.textContent).toContain('(10/03)'));
    expect(cumpleanosPrevia).toHaveBeenCalledWith('55');
  });
});

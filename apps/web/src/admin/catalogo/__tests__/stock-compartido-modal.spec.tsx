import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EditarProductoModal, EditarProductoModalProps } from '../EditarProductoModal';

const SABORES = [
  { id: 's1', nombre: 'Cacao', activo: true, quedan: null, aperturaHoy: false },
  { id: 's2', nombre: 'Jamón y queso', activo: true, quedan: null, aperturaHoy: false },
];

function montar(producto: any, props: Partial<EditarProductoModalProps> = {}) {
  const todo: EditarProductoModalProps = {
    producto, categorias: [{ id: 'c1', nombre: 'Panes' } as any],
    nombre: 'CROISSANT', setNombre: vi.fn(), categoriaId: 'c1', setCategoriaId: vi.fn(), precio: '6.00', setPrecio: vi.fn(),
    oculto: false, setOculto: vi.fn(), controlaStock: producto.controlaStock, setControlaStock: vi.fn(),
    fotoUrl: null, subiendoFoto: false, estadoFoto: 'inactivo', errorFoto: null, alReintentarFoto: vi.fn(),
    alSubirFoto: vi.fn(), alQuitarFoto: vi.fn(), sabores: producto.sabores, setSabores: vi.fn(),
    nuevoSabor: '', setNuevoSabor: vi.fn(), error: '', puedeEditar: true, resumenOpciones: '',
    alAbrirOpciones: vi.fn(), vistaPrevia: null, guardando: false, alGuardar: vi.fn(), alCancelar: vi.fn(),
    porciones: '', setPorciones: vi.fn(), alergenos: [], setAlergenos: vi.fn(), alergenosConfirmados: false, setAlergenosConfirmados: vi.fn(), ...props,
  };
  return render(<MemoryRouter><EditarProductoModal {...todo} /></MemoryRouter>);
}
const prod = (extra: any = {}) => ({ id: 'p1', nombre: 'CROISSANT', categoriaId: 'c1', precio: 6, controlaStock: true, tamanos: [], grupos: [], sabores: SABORES, quedan: 5, aperturaHoy: true, ...extra });
const ir = () => fireEvent.click(screen.getByRole('tab', { name: /Stock y sabores/ }));

describe('Stock compartido entre sabores (editar producto)', () => {
  it('el interruptor aparece solo con sabores y controla stock', () => {
    const { unmount } = montar(prod());
    ir();
    expect(screen.getByRole('checkbox', { name: 'Stock compartido entre sabores' })).toBeInTheDocument();
    expect(screen.getByText('Stock compartido entre sabores (un solo conteo para todos)')).toBeInTheDocument();
    unmount();
    montar(prod({ sabores: [] }));
    ir();
    expect(screen.queryByRole('checkbox', { name: 'Stock compartido entre sabores' })).not.toBeInTheDocument();
  });

  it('sin controlar stock no aparece', () => {
    montar(prod({ controlaStock: false }));
    ir();
    expect(screen.queryByRole('checkbox', { name: 'Stock compartido entre sabores' })).not.toBeInTheDocument();
  });

  it('al marcarlo llama a setStockCompartido; encendido muestra un solo Quedan y sin estado por sabor', () => {
    const set = vi.fn();
    montar(prod(), { stockCompartido: true, setStockCompartido: set });
    ir();
    expect(screen.getByRole('status')).toHaveTextContent('Quedan 5 hoy');
    expect(screen.queryByText('Sin apertura hoy')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Stock compartido entre sabores' }));
    expect(set).toHaveBeenCalledWith(false);
  });
});

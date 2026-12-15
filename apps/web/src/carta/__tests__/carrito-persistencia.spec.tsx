import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { api } from '../../comun/api';
import { CarritoProvider, useCarrito } from '../CarritoContext';
import { CajonCarrito } from '../CajonCarrito';
import { repreciarLineas } from '../repreciarCarrito';
import { LimiteError } from '../../comun/LimiteError';
import type { EstadoLocalCarta, LineaCarrito, ProductoCarta } from '../tipos';

vi.mock('../../comun/api', async () => {
  const real = await vi.importActual<typeof import('../../comun/api')>('../../comun/api');
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});

const CLAVE = 'caprichos_carrito';
const estado = { abierta: true, motivo: 'OK', texto: 'Abierto', abre: '14:00', cierra: '22:00', pausaAltaDemanda: false, tiempoPrometidoMin: 25, altaDemandaMin: 0 } as EstadoLocalCarta;
const lin = (n: string, extra: Partial<LineaCarrito> = {}): LineaCarrito =>
  ({ id: n, productoId: n, nombre: `P${n}`, precioBase: 10, cantidad: 1, llevar: 0, opciones: [], precioUnitario: 10, subtotal: 10, ...extra }) as LineaCarrito;
const prod = (id: string) => ({ id, nombre: `P${id}`, precio: 10, tamanos: [], grupos: [] }) as unknown as ProductoCarta;

let ctx: ReturnType<typeof useCarrito>;
function Espia() {
  ctx = useCarrito();
  return null;
}
const montar = () => render(<CarritoProvider><Espia /><CajonCarrito estadoLocal={estado} /></CarritoProvider>);

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.mocked(api.get).mockReturnValue(new Promise(() => {}) as never);
});

describe('repreciarLineas quita lo que ya no existe', () => {
  it('producto ausente', () => {
    expect(repreciarLineas([lin('1'), lin('2')], [prod('1')]).quitadas).toEqual(['P2']);
  });
  it('tamaño inexistente', () => {
    const r = repreciarLineas([lin('1', { tamanoId: 't9' })], [prod('1')]);
    expect(r.quitadasMotivo).toEqual([{ nombre: 'P1', motivo: 'TAMANO_NO_EXISTE' }]);
  });
});

describe('aviso fijo de líneas quitadas', () => {
  it('aparece, sigue ahí y se descarta con Entendido', () => {
    sessionStorage.setItem(CLAVE, JSON.stringify([lin('1'), lin('2')]));
    montar();
    act(() => ctx.aplicarCarta([prod('1')]));
    act(() => ctx.abrirCajon());
    expect(screen.getByTestId('aviso-lineas-quitadas').textContent).toContain('Quitamos de tu carrito: P2 (ya no está disponible)');
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }));
    expect(screen.queryByTestId('aviso-lineas-quitadas')).toBeNull();
  });
});

describe('persistencia', () => {
  it('migra el formato viejo (arreglo plano) sin perder líneas', () => {
    sessionStorage.setItem(CLAVE, JSON.stringify([lin('1'), lin('2')]));
    montar();
    expect(ctx.lineas).toHaveLength(2);
  });
  it('restaura desde localStorage vigente si sessionStorage está vacío', () => {
    localStorage.setItem(CLAVE, JSON.stringify({ v: 1, ts: Date.now() - 3600_000, lineas: [lin('1')] }));
    montar();
    expect(ctx.lineas).toHaveLength(1);
  });
  it('NO restaura uno vencido (> 24 h)', () => {
    localStorage.setItem(CLAVE, JSON.stringify({ v: 1, ts: Date.now() - 25 * 3600_000, lineas: [lin('1')] }));
    montar();
    expect(ctx.lineas).toHaveLength(0);
  });
  it('guarda en ambos y limpiarCarrito borra ambos', () => {
    montar();
    act(() => ctx.agregarLinea({ productoId: 'a', nombre: 'A', precioBase: 5, cantidad: 1, opciones: [], precioUnitario: 5, subtotal: 5 }));
    expect(JSON.parse(localStorage.getItem(CLAVE)!).lineas).toHaveLength(1);
    expect(JSON.parse(sessionStorage.getItem(CLAVE)!)).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(CLAVE)!).v).toBe(1);
    act(() => ctx.limpiarCarrito());
    expect(localStorage.getItem(CLAVE) && JSON.parse(localStorage.getItem(CLAVE)!).lineas).not.toHaveLength(1);
    expect(ctx.lineas).toHaveLength(0);
  });
  it('storage corrupto: carrito vacío, sin lanzar y sin borrar otras claves', () => {
    sessionStorage.setItem(CLAVE, '{no es json');
    localStorage.setItem('otra', 'x');
    expect(() => montar()).not.toThrow();
    expect(ctx.lineas).toHaveLength(0);
    expect(localStorage.getItem('otra')).toBe('x');
  });
  it('pagehide guarda el carrito', () => {
    montar();
    act(() => ctx.agregarLinea({ productoId: 'a', nombre: 'A', precioBase: 5, cantidad: 1, opciones: [], precioUnitario: 5, subtotal: 5 }));
    localStorage.clear();
    window.dispatchEvent(new Event('pagehide'));
    expect(JSON.parse(localStorage.getItem(CLAVE)!).lineas).toHaveLength(1);
  });
});

describe('límite de error de la carta', () => {
  it('muestra el mensaje y Reintentar', () => {
    let falla = true;
    const Rompe = () => { if (falla) throw new Error('x'); return <div>ok</div>; };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<LimiteError mensaje="Algo falló, tu carrito está guardado."><Rompe /></LimiteError>);
    expect(screen.getByText('Algo falló, tu carrito está guardado.')).toBeTruthy();
    falla = false;
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(screen.getByText('ok')).toBeTruthy();
  });
});

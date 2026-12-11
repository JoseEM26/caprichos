import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { api, ErrorApi } from '../../comun/api';
import { CarritoProvider, useCarrito, ajustarUnidades } from '../CarritoContext';
import { CajonCarrito } from '../CajonCarrito';
import { FormularioCheckout } from '../FormularioCheckout';
import { repreciarLineas } from '../repreciarCarrito';
import type { DatosLocalCarta, EstadoLocalCarta, LineaCarrito, ProductoCarta } from '../tipos';
import * as cuentaModulo from '../cuenta/CuentaContext';
import { alEnvio } from './medioPago';

vi.mock('../../comun/api', async () => {
  const real = await vi.importActual<typeof import('../../comun/api')>('../../comun/api');
  return { ...real, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});

const estado: EstadoLocalCarta = { abierta: true, motivo: 'OK', texto: 'Abierto', abre: '14:00', cierra: '22:00', pausaAltaDemanda: false, tiempoPrometidoMin: 25, altaDemandaMin: 0 };
const datos = {
  nombre: 'Caprichos', direccion: 'Av. 1', telefono: '999888777', whatsapp: '999888777', redes: {}, horario: [],
  mediosPago: { efectivo: { activo: true }, yape: { activo: true }, plin: { activo: true }, transferencia: { activo: true } },
  envioGratisDesde: 70, pedidoMinimo: 0, invitadoPermitido: false, propina: { carta: false, bot: false, tope: 50 },
} as unknown as DatosLocalCarta;

const linea = (extra: Partial<LineaCarrito> = {}): Omit<LineaCarrito, 'id' | 'llevar'> => ({
  productoId: 'prod-1', nombre: 'Frappé', precioBase: 10, cantidad: 2, opciones: [], precioUnitario: 10, subtotal: 20, ...extra,
});

let ctx: ReturnType<typeof useCarrito>;
function Espia() {
  ctx = useCarrito();
  return null;
}

beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  vi.spyOn(cuentaModulo, 'useCuentaOpcional').mockReturnValue(null);
  vi.mocked(api.get).mockReturnValue(new Promise(() => {}) as never);
  vi.mocked(api.post).mockResolvedValue({});
});

describe('1. cantidad y unidades coherentes', () => {
  it('ajustarUnidades recorta y amplía', () => {
    const u = [{ persona: 'A', opciones: [] }, { persona: 'B', opciones: [] }];
    expect(ajustarUnidades(u, 1)).toHaveLength(1);
    const mas = ajustarUnidades(u, 3);
    expect(mas).toHaveLength(3);
    expect(mas[2].persona).toBeUndefined();
  });

  it('bajar la cantidad en el carrito recorta las unidades (no se cobran 2 líneas)', () => {
    render(<CarritoProvider><Espia /></CarritoProvider>);
    act(() => ctx.agregarLinea(linea({ unidades: [{ persona: 'A', opciones: [] }, { persona: 'B', opciones: [] }] })));
    act(() => ctx.actualizarCantidad(ctx.lineas[0].id, -1));
    expect(ctx.lineas[0].cantidad).toBe(1);
    expect(ctx.lineas[0].unidades).toHaveLength(1);
    act(() => ctx.actualizarCantidad(ctx.lineas[0].id, 2));
    expect(ctx.lineas[0].unidades).toHaveLength(3);
  });
});

describe('3. precios vigentes del carrito guardado', () => {
  const prod = { id: 'prod-1', nombre: 'Frappé', precio: 12, tamanos: [], grupos: [] } as unknown as ProductoCarta;

  it('repreciarLineas pone el precio actual y quita lo que ya no existe', () => {
    const l = (o: Partial<LineaCarrito>) => ({ id: 'x', llevar: 0, ...linea(o) }) as LineaCarrito;
    const r = repreciarLineas([l({}), l({ id: 'y', productoId: 'borrado', nombre: 'Viejo' }), l({ id: 'z', ofertaId: 'o1' })], [prod]);
    expect(r.lineas.find((x) => x.id === 'x')).toMatchObject({ precioUnitario: 12, subtotal: 24 });
    expect(r.quitadas).toEqual(['Viejo']);
    expect(r.lineas.find((x) => x.id === 'z')?.precioUnitario).toBe(10); // combos/promos no se tocan
  });

  it('al cargar la carta, aplicarCarta reprecia el carrito y avisa', () => {
    render(<CarritoProvider><Espia /></CarritoProvider>);
    act(() => ctx.agregarLinea(linea()));
    act(() => ctx.aplicarCarta([prod]));
    expect(ctx.lineas[0]).toMatchObject({ precioUnitario: 12, subtotal: 24 });
    expect(ctx.notificacion?.detalle).toMatch(/Precio al día: Frappé/);
    act(() => ctx.aplicarCarta([])); // carta vacía (aún no cargó) no borra nada
    expect(ctx.lineas).toHaveLength(1);
  });
});

describe('2. cupón del cajón se revalida', () => {
  it('al cambiar el carrito el cupón aplicado se quita y se avisa', async () => {
    vi.mocked(api.post).mockResolvedValue({ cupon: { codigoBase: 'PROMO', descripcion: '10%', descuentoCalculado: 2 } });
    render(<CarritoProvider><Espia /><CajonCarrito estadoLocal={estado} datosLocal={datos} /></CarritoProvider>);
    act(() => ctx.agregarLinea(linea()));
    act(() => ctx.abrirCajon());
    fireEvent.change(screen.getByPlaceholderText('Código'), { target: { value: 'promo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(await screen.findByText('PROMO')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Agregar uno más a Frappé'));
    expect(await screen.findByText(/vuelve a aplicar el cupón/)).toBeInTheDocument();
    expect(screen.queryByText('PROMO')).not.toBeInTheDocument();
  });
});

describe('checkout de la carta', () => {
  function Pagina() {
    const { agregarLinea, abrirCheckout } = useCarrito();
    return (
      <div>
        <button onClick={() => { agregarLinea(linea({ cantidad: 1, subtotal: 10 })); abrirCheckout(); }}>Abrir pedido</button>
        <FormularioCheckout estadoLocal={estado} datosLocal={datos} />
      </div>
    );
  }
  async function irAPago(nombre = 'Luis') {
    render(<CarritoProvider><Pagina /></CarritoProvider>);
    fireEvent.click(screen.getByText('Abrir pedido'));
    fireEvent.click(screen.getByRole('button', { name: /Recoger en el local/i }));
    fireEvent.change(screen.getByLabelText(/Nombre completo/i), { target: { value: nombre } });
    fireEvent.change(screen.getByLabelText(/Teléfono celular/i), { target: { value: '912345678' } });
    fireEvent.click(screen.getByRole('button', { name: /^Continuar$/i }));
    return nombre;
  }

  it('8. el nombre exige al menos 2 letras', async () => {
    await irAPago('1 2');
    expect(await screen.findByText(/Escribe tu nombre \(mínimo 2 letras\)/)).toBeInTheDocument();
  });

  it('8. un nombre con tilde y eñe vale', async () => {
    await irAPago('Ñu');
    expect(await screen.findByLabelText(/Paso 2: Ubicación \(actual\)/)).toBeInTheDocument();
  });

  it('4. el mismo pedido reintentado reutiliza la clave; si cambia el contenido o hubo éxito, es otra', async () => {
    const claves: string[] = [];
    let n = 0;
    vi.mocked(api.post).mockImplementation(async (ruta: string, _b: unknown, op?: any) => {
      if (ruta === '/pedidos') {
        claves.push(op.headers['Idempotency-Key']);
        if (++n === 1) throw new ErrorApi('RED', 'cortado', 500);
        return { id: 'p1', codigo: 'CP-1', estado: 'PENDIENTE', total: 10 };
      }
      return {};
    });
    await irAPago();
    fireEvent.click(await screen.findByRole('button', { name: /^Continuar$/i }));
    await alEnvio();
    const enviar = () => fireEvent.click(screen.getByRole('button', { name: /Enviar pedido/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Enviar pedido/i })).not.toBeDisabled());
    enviar();
    await waitFor(() => expect(claves).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole('button', { name: /Enviar pedido/i })).not.toBeDisabled());
    enviar(); // reintento del mismo contenido
    await waitFor(() => expect(claves).toHaveLength(2));
    expect(claves[1]).toBe(claves[0]);
    // éxito → el carrito se vació y el próximo pedido usa otra clave
    await waitFor(() => expect(sessionStorage.getItem('caprichos_carrito')).toBe('[]'));
    fireEvent.click(screen.getByText('Abrir pedido')); // segundo pedido en la misma pestaña
    fireEvent.click(await screen.findByRole('button', { name: /Enviar pedido/i }));
    await waitFor(() => expect(claves).toHaveLength(3));
    expect(claves[2]).not.toBe(claves[1]);
  });

  it('6. mientras la vista previa está en vuelo no deja enviar y no muestra total', async () => {
    let soltar: (v: unknown) => void = () => {};
    let liberada = false;
    vi.mocked(api.post).mockImplementation((ruta: string) =>
      ruta === '/carta/descuentos/vista-previa' && !liberada ? (new Promise((r) => { soltar = r; }) as never) : (Promise.resolve({}) as never));
    await irAPago();
    fireEvent.click(await screen.findByRole('button', { name: /^Continuar$/i }));
    expect(await screen.findByRole('button', { name: /calculando descuentos/i })).toBeDisabled();
    liberada = true;
    await act(async () => soltar({ descuentoTotal: 0, detalles: [] }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /calculando descuentos/i })).not.toBeInTheDocument());
    expect((await alEnvio()).hasAttribute('disabled')).toBe(false);
  });

  it('6. si la vista previa falla avisa, y deja enviar (el servidor recalcula)', async () => {
    vi.mocked(api.post).mockImplementation((ruta: string) =>
      ruta === '/carta/descuentos/vista-previa' ? (Promise.reject(new Error('sin red')) as never) : (Promise.resolve({}) as never));
    await irAPago();
    fireEvent.click(await screen.findByRole('button', { name: /^Continuar$/i }));
    await alEnvio();
    expect(await screen.findByTestId('fallo-descuentos')).toBeInTheDocument();
  });
});

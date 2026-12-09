import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CarritoProvider } from '../CarritoContext';
import { TarjetaOferta } from '../TarjetaOferta';
import { CategoriaCarta, LineaCarrito, ProductoCarta } from '../tipos';
import { OfertaCarta } from '../regaloPromo';

vi.mock('../../comun/api', async (importarOriginal) => {
  const original = await importarOriginal<typeof import('../../comun/api')>();
  return { ...original, api: { ...original.api, get: () => new Promise(() => {}), post: () => new Promise(() => {}) } };
});

// Cuchareables: por sabor, sin tamaños (unidades sueltas), como en producción
const cuchareables = {
  id: '100', nombre: 'CUCHAREABLES', descripcion: null, fotoUrl: null, precio: 10, tamanos: [], grupos: [],
  sabores: [
    { id: 'o', nombre: 'OREO', disponible: true, quedan: 4 },
    { id: 'c', nombre: 'CHOCOBERRY', disponible: true, quedan: 5 },
  ],
  noSumaBeneficios: false, agotadoHasta: null, disponible: true, controlaStock: true, saboresConStock: true, quedan: 9,
} as unknown as ProductoCarta;
const categorias = [{ id: '7', nombre: 'POSTRES', orden: 1, productos: [cuchareables] }] as unknown as CategoriaCarta[];
const promo = {
  id: '12', nombre: '¡EL 3ER CUCHAREABLE DE REGALO!', descripcion: null, tipo: 'REGALO', lleva: 2, paga: null, alcanceProductoId: '100',
  alcanceCategoriaId: null, productoNombre: 'CUCHAREABLES', categoriasNombres: [], independiente: true,
  regaloProductoIds: ['100'], regaloProductos: [{ id: '100', nombre: 'CUCHAREABLES' }], regaloCantidad: 1,
  incluyeEnvioGratis: true, activo: true, vigenteAhora: true, creadoEn: '',
} as unknown as OfertaCarta;

const carrito = (): LineaCarrito[] => JSON.parse(sessionStorage.getItem('caprichos_carrito') ?? '[]');
const mas = (s: string, veces = 1) => {
  for (let i = 0; i < veces; i++) fireEvent.click(screen.getByRole('button', { name: `Agregar una de ${s}` }));
};
const abrir = () =>
  render(
    <CarritoProvider>
      <TarjetaOferta oferta={promo} productos={[cuchareables]} categorias={categorias} esMovilPreview={false} />
    </CarritoProvider>,
  );
const pedir = () => fireEvent.click(screen.getByRole('button', { name: /Pedir esta promo/ }));

beforeEach(() => sessionStorage.clear());

describe('Promo 3er cuchareable de regalo: un paquete cerrado de 2 + 1 de regalo', () => {
  it('el paquete pide exactamente 2 sabores y no tiene selector de cantidad', () => {
    abrir();
    pedir();
    expect(screen.getByTestId('paso-paquete').textContent).toContain('Paso 1 de 2');
    expect(screen.queryByRole('button', { name: 'Más' })).toBeNull();
    expect(screen.getByText('Elegidas 0 de 2')).toBeTruthy();
    mas('OREO');
    expect((screen.getByRole('button', { name: /Elige los sabores/ }) as HTMLButtonElement).disabled).toBe(true);
    mas('CHOCOBERRY');
    mas('CHOCOBERRY'); // ya hay 2: no deja pasar de 2
    expect(screen.getByText('Elegidas 2 de 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Siguiente: elegir mi regalo/ })).toBeTruthy();
  });

  it('el regalo es obligatorio: sin él no se agrega, y cancelar quita el paquete', () => {
    abrir();
    pedir();
    mas('OREO', 2);
    fireEvent.click(screen.getByRole('button', { name: /Siguiente: elegir mi regalo/ }));
    expect(screen.getByTestId('paso-regalo').textContent).toContain('Paso 2 de 2');
    expect((screen.getByRole('button', { name: /Elige los sabores/ }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar ventana de producto' }));
    expect(carrito()).toHaveLength(0);
  });

  it('paquete completo: 2 pagados + 1 regalo atados por paqueteId; un segundo paquete es aparte', () => {
    abrir();
    for (let i = 0; i < 2; i++) {
      pedir();
      mas('OREO', 1);
      mas('CHOCOBERRY', 1);
      fireEvent.click(screen.getByRole('button', { name: /Siguiente: elegir mi regalo/ }));
      mas('CHOCOBERRY', 1);
      fireEvent.click(screen.getByRole('button', { name: /Agregar regalo al pedido/ }));
    }
    const lineas = carrito();
    expect(lineas).toHaveLength(4);
    const paquetes = lineas.filter((l) => !l.esRegalo);
    const regalos = lineas.filter((l) => l.esRegalo);
    expect(paquetes.map((l) => l.cantidad)).toEqual([2, 2]);
    expect(regalos.every((l) => l.cantidad === 1 && l.precioUnitario === 0)).toBe(true);
    expect(paquetes[0].paqueteId).not.toBe(paquetes[1].paqueteId);
    expect(regalos.map((l) => l.regaloDePaqueteId)).toEqual(paquetes.map((l) => l.paqueteId));
  });
});

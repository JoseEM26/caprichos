import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BloqueRegalo } from '../BloqueRegalo';
import { avisoRegaloFaltaPoco, regaloCumplido, promoDeliveryGratis } from '../regaloPromo';
import { textoRegaloTarjeta } from '../regaloPromo';
import { AvisoTeFaltaPoco, obtenerAvisoTeFaltaPoco } from '../AvisoTeFaltaPoco';
import { OfertaItem } from '../../admin/ofertas/ofertasApi';
import { CategoriaCarta, LineaCarrito } from '../tipos';

const regalo: OfertaItem = {
  id: 'r1',
  tipo: 'REGALO',
  nombre: 'Regalo por 6 donas',
  lleva: 6,
  paga: null,
  alcanceProductoId: '10',
  productoNombre: 'Donas',
  regaloProductoIds: ['20', '21'],
  regaloCantidad: 1,
  regaloProductos: [
    { id: '20', nombre: 'Frappé' },
    { id: '21', nombre: 'Cappuccino' },
  ],
  incluyeEnvioGratis: true,
  horaHasta: '22:00',
  compraMinima: null,
  activo: true,
  visibleCarta: true,
  vigenteAhora: true,
  creadoEn: '',
} as OfertaItem;

const linea = (productoId: string, cantidad: number, subtotal: number): LineaCarrito =>
  ({ id: `l${productoId}`, productoId, nombre: 'X', precioBase: subtotal / cantidad, precioUnitario: subtotal / cantidad, cantidad, subtotal, opciones: [], llevar: 0 }) as LineaCarrito;

const categorias = [{ id: 'c1', nombre: 'Donas', productos: [{ id: '10' }] }] as unknown as CategoriaCarta[];

vi.mock('../CarritoContext', () => ({
  useCarrito: () => ({ abrirModalProducto: vi.fn(), cantidadTotal: 0, subtotal: 0, lineas: [], inventario: {} }),
}));

describe('regalo por compra: regla de cumplimiento', () => {
  it('cumple con 6 o más unidades del producto de alcance', () => {
    const r = regaloCumplido([regalo], [linea('10', 6, 36)], 36, categorias);
    expect(r?.oferta.id).toBe('r1');
    expect(r?.productos.map((p) => p.nombre)).toEqual(['Frappé', 'Cappuccino']);
  });

  it('no cumple con 4 unidades y no hay monto mínimo', () => {
    expect(regaloCumplido([regalo], [linea('10', 4, 24)], 24, categorias)).toBeNull();
  });

  it('cumple por monto mínimo aunque no lleguen las unidades', () => {
    const porMonto = { ...regalo, lleva: null, compraMinima: 50 } as OfertaItem;
    expect(regaloCumplido([porMonto], [linea('99', 1, 60)], 60, categorias)).not.toBeNull();
    expect(regaloCumplido([porMonto], [linea('99', 1, 40)], 40, categorias)).toBeNull();
  });

  it('una promo inactiva o sin regalos no cuenta', () => {
    expect(regaloCumplido([{ ...regalo, activo: false }], [linea('10', 6, 36)], 36, categorias)).toBeNull();
    expect(regaloCumplido([{ ...regalo, regaloProductos: [] }], [linea('10', 6, 36)], 36, categorias)).toBeNull();
  });

  it('cuenta unidades por categoría cuando el alcance es una categoría', () => {
    const porCat = { ...regalo, alcanceProductoId: null, alcanceCategoriaIds: ['c1'] } as OfertaItem;
    expect(regaloCumplido([porCat], [linea('10', 3, 18), linea('10', 3, 18)], 36, categorias)).not.toBeNull();
  });

  it('delivery gratis por la promo de regalo o por un combo en el carrito', () => {
    expect(promoDeliveryGratis([regalo], [linea('10', 6, 36)], 36, categorias)).toBe(true);
    expect(promoDeliveryGratis([regalo], [linea('10', 2, 12)], 12, categorias)).toBe(false);
    const combo = { id: 'c9', tipo: 'COMBO', incluyeEnvioGratis: true, activo: true } as OfertaItem;
    const lineaCombo = { ...linea('30', 1, 33), ofertaId: 'c9' } as LineaCarrito;
    expect(promoDeliveryGratis([combo], [lineaCombo], 33, categorias)).toBe(true);
  });

  it('avisa «te falta poco» a 2 unidades o menos', () => {
    expect(avisoRegaloFaltaPoco([regalo], [linea('10', 4, 24)], 24, categorias)).toBe('Agrega 2 más de Donas y te regalamos Frappé o Cappuccino');
    expect(avisoRegaloFaltaPoco([regalo], [linea('10', 1, 6)], 6, categorias)).toBeNull();
  });

  it('la tarjeta explica la promo', () => {
    expect(textoRegaloTarjeta(regalo)).toBe('Compra 6 × Donas y llévate de regalo: Frappé o Cappuccino');
  });
});

describe('BloqueRegalo del checkout', () => {
  it('no cumple: no muestra nada', () => {
    const { container } = render(<BloqueRegalo regalo={null} elegidoId={null} onElegir={() => {}} />);
    expect(container.innerHTML).toBe('');
  });

  it('cumple con un solo regalo: lo dice sin selector', () => {
    const sin = { oferta: { ...regalo, regaloProductos: [{ id: '20', nombre: 'Frappé' }] } as OfertaItem, productos: [{ id: '20', nombre: 'Frappé' }] };
    render(<BloqueRegalo regalo={sin} elegidoId={null} onElegir={() => {}} />);
    expect(screen.getByText(/te regalamos Frappé/)).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('con varios regalos: el primero por defecto y elegir otro avisa', () => {
    const onElegir = vi.fn();
    const cumple = regaloCumplido([regalo], [linea('10', 6, 36)], 36, categorias)!;
    render(<BloqueRegalo regalo={cumple} elegidoId={null} onElegir={onElegir} />);
    expect((screen.getByLabelText('Frappé') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByLabelText('Cappuccino'));
    expect(onElegir).toHaveBeenCalledWith('21');
  });
});

describe('aviso de falta poco con regalo', () => {
  it('obtenerAvisoTeFaltaPoco propone el regalo cuando faltan 2 donas', () => {
    const aviso = obtenerAvisoTeFaltaPoco({ lineas: [linea('10', 4, 24)], subtotal: 24, ofertas: [regalo], categorias });
    expect(aviso).toEqual({ tipo: 'REGALO', texto: 'Agrega 2 más de Donas y te regalamos Frappé o Cappuccino' });
  });

  it('AvisoTeFaltaPoco muestra el texto del regalo', () => {
    render(<AvisoTeFaltaPoco lineas={[linea('10', 5, 30)]} subtotal={30} ofertas={[regalo]} categorias={categorias} />);
    expect(screen.getByTestId('aviso-te-falta-poco').textContent).toMatch(/Agrega 1 más de Donas/);
  });
});

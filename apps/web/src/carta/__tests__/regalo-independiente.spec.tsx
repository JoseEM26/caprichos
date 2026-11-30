import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BloqueRegalo } from '../BloqueRegalo';
import { regaloCumplido, promoDeliveryGratis, avisoRegaloFaltaPoco, textoRegaloTarjeta, textoPaquete, OfertaCarta } from '../regaloPromo';
import { CategoriaCarta, LineaCarrito } from '../tipos';

// Donas con dos presentaciones: media docena (valor V-MD) y unidad suelta (valor V-U)
const categorias = [
  {
    id: 'c1', nombre: 'Donas', orden: 1,
    productos: [{
      id: '10', nombre: 'Donas Artesanales', tamanos: [
        { id: 'md', nombre: 'Media docena', precio: 22, tamanoValorId: 'V-MD' },
        { id: 'u', nombre: 'Unidad', precio: 4, tamanoValorId: 'V-U' },
      ],
    }],
  },
] as unknown as CategoriaCarta[];

const base = {
  id: 'r1', tipo: 'REGALO', nombre: 'Media docena + regalo', lleva: 1, paga: null, alcanceProductoId: '10',
  productoNombre: 'Donas Artesanales', alcanceTamanoValorId: 'V-MD', alcanceTamanoNombre: 'Media docena',
  regaloProductoIds: ['20', '21'], regaloProductos: [{ id: '20', nombre: 'Frappé' }, { id: '21', nombre: 'Cappuccino' }],
  regaloCantidad: 1, incluyeEnvioGratis: true, horaHasta: '22:00', compraMinima: null,
  activo: true, visibleCarta: true, vigenteAhora: true, independiente: true, creadoEn: '',
} as unknown as OfertaCarta;

const linea = (tamanoId: string, cantidad: number, extra: Partial<LineaCarrito> = {}): LineaCarrito =>
  ({ id: `l-${tamanoId}-${cantidad}-${extra.ofertaId ?? ''}`, productoId: '10', nombre: 'Donas Artesanales', tamanoId, precioBase: 22, precioUnitario: 22, cantidad, subtotal: 22 * cantidad, opciones: [], llevar: 0, ...extra }) as LineaCarrito;

describe('regalo con presentación exigida', () => {
  const noIndependiente = { ...base, independiente: false } as OfertaCarta;

  it('una media docena cumple la promo que pide 1 media docena', () => {
    expect(regaloCumplido([noIndependiente], [linea('md', 1)], 22, categorias)?.oferta.id).toBe('r1');
  });

  it('6 unidades sueltas NO cumplen la promo que pide media docena', () => {
    expect(regaloCumplido([noIndependiente], [linea('u', 6)], 24, categorias)).toBeNull();
  });

  it('el aviso nombra la presentación: «Agrega 1 Media docena de Donas Artesanales»', () => {
    const dosMedias = { ...noIndependiente, lleva: 2 } as OfertaCarta;
    expect(avisoRegaloFaltaPoco([dosMedias], [linea('md', 1)], 22, categorias)).toBe(
      'Agrega 1 Media docena de Donas Artesanales y te regalamos Frappé o Cappuccino',
    );
  });

  it('el texto de la tarjeta nombra la presentación', () => {
    expect(textoRegaloTarjeta(noIndependiente, categorias)).toBe(
      'Compra 1 × Media docena de Donas Artesanales y llévate de regalo: Frappé o Cappuccino',
    );
  });
});

describe('promo independiente: solo cuenta lo que se pidió como paquete', () => {
  it('una media docena suelta (sin la marca de la promo) NO la activa', () => {
    expect(regaloCumplido([base], [linea('md', 1)], 22, categorias)).toBeNull();
    expect(promoDeliveryGratis([base], [linea('md', 1)], 22, categorias)).toBe(false);
  });

  it('la línea marcada con su ofertaId la activa, con regalo y delivery gratis', () => {
    const carrito = [linea('md', 1, { ofertaId: 'r1' })];
    expect(regaloCumplido([base], carrito, 22, categorias)?.productos.map((p) => p.nombre)).toEqual(['Frappé', 'Cappuccino']);
    expect(promoDeliveryGratis([base], carrito, 22, categorias)).toBe(true);
  });

  it('una marca de otra promo no cuenta', () => {
    expect(regaloCumplido([base], [linea('md', 1, { ofertaId: 'otra' })], 22, categorias)).toBeNull();
  });

  it('quitar la línea de la promo quita el regalo y el delivery gratis', () => {
    const conPromo = [linea('md', 1, { ofertaId: 'r1' })];
    expect(regaloCumplido([base], conPromo, 22, categorias)).not.toBeNull();
    expect(regaloCumplido([base], [], 0, categorias)).toBeNull();
    expect(promoDeliveryGratis([base], [], 0, categorias)).toBe(false);
  });

  it('no se activa por monto mínimo', () => {
    expect(regaloCumplido([{ ...base, compraMinima: 10 } as OfertaCarta], [], 50, categorias)).toBeNull();
  });

  it('no avisa «te falta poco» (no se completa sola)', () => {
    expect(avisoRegaloFaltaPoco([base], [linea('md', 1, { ofertaId: 'otra' })], 22, categorias)).toBeNull();
  });

  it('el paquete se describe con su cantidad y presentación', () => {
    expect(textoPaquete(base)).toBe('1 × Media docena de Donas Artesanales');
  });
});

describe('promo independiente en el checkout: el regalo se elige y se quita con la línea', () => {
  it('con la línea de la promo, el cliente elige el regalo (por defecto el primero)', () => {
    const onElegir = vi.fn();
    const carrito = [linea('md', 1, { ofertaId: 'r1' })];
    const regalo = regaloCumplido([base], carrito, 22, categorias);
    render(<BloqueRegalo regalo={regalo} elegidoId={null} onElegir={onElegir} />);
    expect((screen.getByRole('radio', { name: 'Frappé' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Cappuccino' }));
    expect(onElegir).toHaveBeenCalledWith('21');
  });

  it('quitar la línea de la promo quita el bloque del regalo', () => {
    const regalo = regaloCumplido([base], [], 0, categorias);
    const { container } = render(<BloqueRegalo regalo={regalo} elegidoId={null} onElegir={vi.fn()} />);
    expect(container.innerHTML).toBe('');
  });
});

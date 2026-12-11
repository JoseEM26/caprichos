import { describe, it, expect } from 'vitest';
import { infoStockDe, mezclasDisponibles } from '../stock';

const croissant: any = {
  controlaStock: true, quedan: 6, disponible: true, saboresConStock: true, stockCompartidoSabores: true,
  sabores: [
    { id: 'a', nombre: 'Cacao', disponible: true, quedan: null },
    { id: 'b', nombre: 'Jamón', disponible: true, quedan: null },
    { id: 'c', nombre: 'Pollo', disponible: true, quedan: null },
  ],
};

describe('carta con stock compartido entre sabores', () => {
  it('un solo «Quedan N»: el tope de la mezcla sale del saldo del producto y descuenta lo que ya va en el carrito', () => {
    const info = infoStockDe(croissant);
    expect(info.quedan).toBe(6);
    expect(info.compartido).toBe(true);
    expect(mezclasDisponibles(info, [], '1', 1)).toBe(6);
    const lineas: any[] = [{ id: 'l1', productoId: '1', cantidad: 4, unidadesPorMezcla: 1, sabores: [{ saborId: 'a', cantidad: 4 }] }];
    expect(mezclasDisponibles(info, lineas, '1', 1)).toBe(2);
  });

  it('sin el interruptor el tope sigue siendo por sabor', () => {
    const info = infoStockDe({ ...croissant, stockCompartidoSabores: false, sabores: [{ id: 'a', nombre: 'Cacao', disponible: true, quedan: 2 }] });
    expect(info.compartido).toBeUndefined();
    expect(mezclasDisponibles(info, [], '1', 1)).toBe(2);
  });
});

import { describe, expect, it } from 'vitest';
import type { Pedido } from '../pedidosApi';
import { esCerrado } from '../estadosCaja';
import { accionDePedido } from '../accionesCaja';

const ped = (extra: Partial<Pedido> = {}) =>
  ({ id: '1', codigo: 'CP-1', estado: 'LISTO', modalidad: 'MESA', pago_estado: 'PAGADO', total: 20, lineas: [], ...extra }) as unknown as Pedido;
const todo = () => true;

describe('entrega en un solo paso', () => {
  it('ENTREGAR de un pedido de mesa ya pagado va directo a ENTREGADO (sin paso «Ya lo llevé»)', () => {
    const a = accionDePedido(ped({ entregado_mesa_en: null }), todo);
    expect(a).toMatchObject({ tipo: 'estado', texto: 'ENTREGAR', nuevoEstado: 'ENTREGADO' });
  });

  it('pedido pagado entregado sale de activos (no aparece ni tiene acción)', () => {
    const p = ped({ estado: 'ENTREGADO', entregado_en: '2026-12-17T13:00:00Z' });
    expect(esCerrado(p)).toBe(true);
    expect(accionDePedido(p, todo)).toBeNull();
  });
});

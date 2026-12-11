import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api } from '../../../comun/api';
import { comprasApi } from '../comprasApi';

describe('comprasApi: verbo y ruta (deben coincidir con el controlador)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api, 'post').mockResolvedValue({ ok: true } as any);
  });

  it('pagar', async () => {
    await comprasApi.marcarPagada('7');
    expect(api.post).toHaveBeenCalledWith('/admin/compras/7/pagar');
  });
  it('anular compra', async () => {
    await comprasApi.anularCompra('7', 'error');
    expect(api.post).toHaveBeenCalledWith('/admin/compras/7/anular', { motivo: 'error' });
  });
  it('anular pedido a proveedor', async () => {
    await comprasApi.anularPedidoProveedor('3', 'x');
    expect(api.post).toHaveBeenCalledWith('/admin/compras/pedidos-proveedor/3/anular', { motivo: 'x' });
  });
  it('estado de proveedor llama a activar o desactivar', async () => {
    await comprasApi.cambiarEstadoProveedor('5', true);
    expect(api.post).toHaveBeenLastCalledWith('/admin/compras/proveedores/5/activar');
    await comprasApi.cambiarEstadoProveedor('5', false);
    expect(api.post).toHaveBeenLastCalledWith('/admin/compras/proveedores/5/desactivar');
  });
});

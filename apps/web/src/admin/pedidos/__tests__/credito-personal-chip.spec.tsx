import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PedidoDetalle } from '../PedidoDetalle';
import { Pedido } from '../pedidosApi';

vi.mock('../../../comun/sesion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../comun/sesion')>()),
  useSesion: () => ({ tiene: () => false, usuario: null }),
}));
vi.mock('../../creditos/creditosApi', () => ({
  listarPersonalActivo: vi.fn().mockResolvedValue([]),
  registrarConsumoCredito: vi.fn(),
}));

const personal = (extra: Partial<Pedido> = {}) =>
  ({ id: '1', codigo: 'CP-W673', canal: 'CAJA', modalidad: 'LLEVAR', estado: 'ENTREGADO', pago_estado: 'PAGADO', pago_metodo: 'YAPE', es_personal: true, subtotal: 8, descuento: 2, total: 6, lineas: [], ...extra }) as unknown as Pedido;

const ver = (p: Pedido) =>
  render(
    <MemoryRouter>
      <PedidoDetalle pedido={p} alActualizar={() => {}} alAgregarExtra={() => {}} />
    </MemoryRouter>,
  );

describe('PedidoDetalle ▸ chip del crédito del personal sigue al estado real del crédito', () => {
  it('crédito sin saldar: «se paga en su cuenta»', () => {
    ver(personal({ consumoPersonal: { pagado_en: null, pago_medio: null } }));
    expect(screen.getByText('Crédito del personal · se paga en su cuenta')).toBeTruthy();
  });

  it('sin dato del crédito (respuesta antigua): se mantiene «se paga en su cuenta»', () => {
    ver(personal());
    expect(screen.getByText('Crédito del personal · se paga en su cuenta')).toBeTruthy();
  });

  it('crédito saldado con Yape: dice «ya pagado (Yape)» y ya no «se paga en su cuenta»', () => {
    ver(personal({ consumoPersonal: { pagado_en: '2026-12-02T15:00:00.000Z', pago_medio: 'YAPE' } }));
    expect(screen.getByText('Crédito del personal · ya pagado (Yape)')).toBeTruthy();
    expect(screen.queryByText('Crédito del personal · se paga en su cuenta')).toBeNull();
  });

  it('crédito saldado por planilla: «descontado en planilla»', () => {
    ver(personal({ consumoPersonal: { pagado_en: '2026-12-02T15:00:00.000Z', pago_medio: 'PLANILLA' } }));
    expect(screen.getByText('Crédito del personal · ya pagado (descontado en planilla)')).toBeTruthy();
  });
});

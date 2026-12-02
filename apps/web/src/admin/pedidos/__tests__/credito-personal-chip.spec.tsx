import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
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

  it('crédito saldado con Yape: dice «ya cobrado (Yape)» y ya no «se paga en su cuenta»', () => {
    ver(personal({ consumoPersonal: { pagado_en: '2026-12-02T15:00:00.000Z', pago_medio: 'YAPE' } }));
    expect(screen.getByText('Crédito del personal · ya cobrado (Yape)')).toBeTruthy();
    expect(screen.queryByText('Crédito del personal · se paga en su cuenta')).toBeNull();
  });

  it('crédito saldado por planilla: «descontado en planilla»', () => {
    ver(personal({ consumoPersonal: { pagado_en: '2026-12-02T15:00:00.000Z', pago_medio: 'PLANILLA' } }));
    expect(screen.getByText('Crédito del personal · ya cobrado (descontado en planilla)')).toBeTruthy();
  });
});


describe('Pestaña «Pago y voucher» ▸ un pedido del personal no dice «PAGADO · YAPE» mientras el crédito sigue por cobrar', () => {
  const abrirPago = (p: Pedido) => {
    ver(p);
    fireEvent.click(screen.getByRole('tab', { name: 'Pago y voucher' }));
  };

  it('crédito por cobrar (caso CP-W673: el medio quedó en Yape): «CRÉDITO POR COBRAR», medio «Crédito del personal» y aviso de que sigue sin cobrarse', () => {
    abrirPago(personal({ consumoPersonal: { pagado_en: null, pago_medio: null } }));
    expect(screen.getByTestId('estado-pago').textContent).toBe('CRÉDITO POR COBRAR');
    expect(screen.queryByText('PAGADO')).toBeNull();
    expect(screen.getByTestId('medio-pago').textContent).toBe('Crédito del personal');
    expect(screen.getByTestId('detalle-credito').textContent).toContain('Aún no se cobra al trabajador');
    expect(screen.getByTestId('detalle-credito').textContent).toContain('El medio indicado fue Yape');
  });

  it('crédito cobrado con Yape: «CRÉDITO COBRADO», medio «Yape» y la fecha del cobro', () => {
    abrirPago(personal({ consumoPersonal: { pagado_en: '2026-12-02T15:00:00.000Z', pago_medio: 'YAPE' } }));
    expect(screen.getByTestId('estado-pago').textContent).toBe('CRÉDITO COBRADO');
    expect(screen.getByTestId('medio-pago').textContent).toBe('Yape');
    expect(screen.getByTestId('detalle-credito').textContent).toContain('Cobrado al trabajador el 02/12/2026');
  });

  it('un pedido que no es del personal se ve como siempre: PAGADO y su medio', () => {
    abrirPago(personal({ es_personal: false }));
    expect(screen.getByTestId('estado-pago').textContent).toBe('PAGADO');
    expect(screen.queryByTestId('detalle-credito')).toBeNull();
    expect(within(screen.getByLabelText('Estado del cobro')).getByText('YAPE')).toBeTruthy();
  });
});

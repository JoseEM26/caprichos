import { fidelidadParaTicket, mensajeFidelidad } from './fidelidad-ticket';

describe('fidelidad del ticket', () => {
  it('mensajes según registro y saldo', () => {
    expect(mensajeFidelidad(0, false)).toContain('Regístrate');
    expect(mensajeFidelidad(12.5, false)).toContain('Crea tu contraseña');
    expect(mensajeFidelidad(0, true)).toContain('acumula');
    expect(mensajeFidelidad(7.5, true)).toContain('Te faltan 2.50 puntos');
    expect(mensajeFidelidad(23, true)).toContain('S/ 23.00');
  });

  const prisma = (party: any) => ({ party: { findUnique: jest.fn().mockResolvedValue(party) } }) as any;
  const base = { estado: 'ACTIVO', cuentaCliente: { hash: 'h', activo: true, clave_cambiada_en: new Date('2026-11-10') }, consentimientos: [], roles: [{ hasta: null, customer_detail: { puntos: 15 } }] };

  it('cliente verificado con puntos', async () => {
    const r = await fidelidadParaTicket(prisma(base), { canal: 'CARTA', party_id: 5n, puntos_ganados: 2 }, '******321');
    expect(r).toMatchObject({ telefono: '******321', puntos: 15, ganados: 2, registrado: true });
  });
  it('sin contraseña = sin registrar', async () => {
    const r = await fidelidadParaTicket(prisma({ ...base, cuentaCliente: null }), { canal: 'CAJA', party_id: 1n, cliente_party_id: 5n }, null);
    expect(r).toMatchObject({ registrado: false, puntos: 15 });
  });
  it('pedido sin cliente o fallo de base: null, sin lanzar', async () => {
    expect(await fidelidadParaTicket(prisma(base), { canal: 'CAJA', party_id: 1n }, null)).toBeNull();
    const rota = { party: { findUnique: jest.fn().mockRejectedValue(new Error('x')) } } as any;
    expect(await fidelidadParaTicket(rota, { canal: 'CARTA', party_id: 5n }, null)).toBeNull();
  });
});

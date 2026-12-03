import { esSoloReparto } from './roles-usuario';

describe('esSoloReparto (REPARTIDOR o APOYO_DELIVERY sin rol amplio)', () => {
  it('REPARTIDOR y APOYO_DELIVERY principal', () => {
    expect(esSoloReparto({ rol: 'REPARTIDOR' })).toBe(true);
    expect(esSoloReparto({ rol: 'APOYO_DELIVERY' })).toBe(true);
  });
  it('APOYO_DELIVERY como rol extra de un mozo también queda restringido', () => {
    expect(esSoloReparto({ rol: 'MOZO', roles: ['MOZO', 'APOYO_DELIVERY'] })).toBe(true);
  });
  it('un rol amplio combinado manda: no es solo reparto', () => {
    expect(esSoloReparto({ rol: 'CAJERO', roles: ['CAJERO', 'APOYO_DELIVERY'] })).toBe(false);
    expect(esSoloReparto({ rol: 'ADMIN' })).toBe(false);
    expect(esSoloReparto({ rol: 'MOZO' })).toBe(false);
    expect(esSoloReparto(undefined)).toBe(false);
  });
});

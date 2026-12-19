import { celularCajaCanonico, digitosCelularCaja, esCelularExtranjero } from './celular-caja.util';

describe('celularCajaCanonico (Caja y mozo)', () => {
  it('celular peruano de 9 dígitos sigue igual (espacios y guiones se ignoran)', () => {
    expect(celularCajaCanonico('987654321')).toBe('987654321');
    expect(celularCajaCanonico('987 654-321')).toBe('987654321');
    expect(celularCajaCanonico('51 987654321')).toBe('987654321');
    expect(celularCajaCanonico('+51 987654321')).toBe('987654321');
  });

  it('número internacional con + y código de país es válido y conserva el código', () => {
    expect(celularCajaCanonico('+52 81 1037 9342')).toBe('+528110379342');
    expect(celularCajaCanonico('+1 (212) 555-0123')).toBe('+12125550123');
  });

  it('rechaza letras, números muy cortos o muy largos y el relleno 999999999', () => {
    expect(celularCajaCanonico('98765abc1')).toBeNull();
    expect(celularCajaCanonico('+52 81 10')).toBeNull(); // 4 dígitos: muy corto
    expect(celularCajaCanonico('+5281103793421234567')).toBeNull(); // más de 15 dígitos
    expect(celularCajaCanonico('+52 abc')).toBeNull();
    expect(celularCajaCanonico('98765432')).toBeNull(); // peruano de 8 dígitos
    expect(celularCajaCanonico('999999999')).toBeNull();
    expect(celularCajaCanonico('')).toBeNull();
    expect(celularCajaCanonico(null)).toBeNull();
  });

  it('+51 con formato inválido no pasa como extranjero', () => {
    expect(celularCajaCanonico('+51 1 234567')).toBeNull(); // fijo de Lima, no celular
    expect(celularCajaCanonico('+51 887654321')).toBeNull(); // no empieza con 9
    expect(celularCajaCanonico('+51 999999999')).toBeNull();
  });

  it('un + fuera de lugar es inválido', () => {
    expect(celularCajaCanonico('52+81103793')).toBeNull();
    expect(celularCajaCanonico('++528110379342')).toBeNull();
  });
});

describe('digitosCelularCaja y esCelularExtranjero', () => {
  it('guarda solo dígitos con el código de país', () => {
    expect(digitosCelularCaja('+528110379342')).toBe('528110379342');
    expect(digitosCelularCaja('987654321')).toBe('987654321');
  });

  it('solo el extranjero (con +) es sin cuenta', () => {
    expect(esCelularExtranjero('+528110379342')).toBe(true);
    expect(esCelularExtranjero('987654321')).toBe(false);
    expect(esCelularExtranjero(null)).toBe(false);
  });
});

import { resolverDisposicionCarta } from './disposicion-carta';

describe('títulos propios de las secciones de la carta', () => {
  it('sin nada guardado, no hay títulos propios (la carta se ve como siempre)', () => {
    expect(resolverDisposicionCarta(undefined).carta.categorias).toEqual({});
    expect(resolverDisposicionCarta({ carta: { columnasPc: '3' } }).carta).toEqual({ columnasPc: '3', categorias: {} });
  });

  it('guarda título y nota recortados y descarta lo vacío', () => {
    const r = resolverDisposicionCarta({ carta: { categorias: { COMBOS: { titulo: '  Combos y promos ', nota: '' }, FRAPPES: { titulo: '', nota: '' } } } }, true);
    expect(r.carta.categorias).toEqual({ COMBOS: { titulo: 'Combos y promos' } });
  });

  it('al guardar (estricto) rechaza textos demasiado largos', () => {
    expect(() => resolverDisposicionCarta({ carta: { categorias: { COMBOS: { titulo: 'x'.repeat(61) } } } }, true)).toThrow(/60 letras/);
    expect(() => resolverDisposicionCarta({ carta: { categorias: { COMBOS: { nota: 'x'.repeat(141) } } } }, true)).toThrow(/140 letras/);
  });
});

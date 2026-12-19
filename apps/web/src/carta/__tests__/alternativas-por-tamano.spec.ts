import { describe, it, expect } from 'vitest';
import { ofertaConTamano } from '../ReemplazoCombo';
import type { OfertaItem } from '../../admin/ofertas/ofertasApi';

/** Capriquitos: Junior (id 7) y Regular (id 8). Una parte FIJO con alternativa para Junior, otra para Regular y una para todos. */
const oferta = {
  id: '4',
  tipo: 'COMBO',
  nombre: 'Capriquitos',
  combosParte: [
    {
      id: '1',
      tipo: 'FIJO',
      cantidad: 1,
      categorias: [],
      productos: ['17'],
      principalNombre: 'Oso',
      alternativas: [
        { id: '37', nombre: 'Auto', cantidad: 1, disponible: true, tamanoValorId: '7', tamanoNombre: 'Junior' },
        { id: '38', nombre: 'Bici', cantidad: 1, disponible: true, tamanoValorId: '8', tamanoNombre: 'Regular' },
        { id: '39', nombre: 'Pelota', cantidad: 1, disponible: true, tamanoValorId: null, tamanoNombre: null },
      ],
    },
  ],
} as unknown as OfertaItem;

const ids = (o: OfertaItem | null) => (o?.combosParte?.[0].alternativas ?? []).map((a) => a.id);

describe('Carta: alternativas filtradas por el tamaño del combo', () => {
  it('Junior ofrece su alternativa y la de todos, no la de Regular', () => {
    expect(ids(ofertaConTamano(oferta, '7'))).toEqual(['37', '39']);
  });

  it('Regular ofrece su alternativa y la de todos, no la de Junior', () => {
    expect(ids(ofertaConTamano(oferta, '8'))).toEqual(['38', '39']);
  });

  it('sin tamaño elegido solo quedan las de todos', () => {
    expect(ids(ofertaConTamano(oferta, null))).toEqual(['39']);
  });

  it('un combo sin tamaños en sus alternativas no cambia (misma oferta)', () => {
    const plano = {
      ...oferta,
      combosParte: [{ ...oferta.combosParte![0], alternativas: [{ id: '39', nombre: 'Pelota', cantidad: 1, disponible: true, tamanoValorId: null }] }],
    } as unknown as OfertaItem;
    expect(ofertaConTamano(plano, '7')).toBe(plano);
  });
});

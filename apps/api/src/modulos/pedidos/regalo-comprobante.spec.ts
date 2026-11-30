import { lineasParaComprobante } from './lineas-combo.util';

describe('Comprobante con regalo de promo', () => {
  it('el regalo (es_regalo) y la cortesía no salen en el comprobante; el producto del paquete sí', () => {
    const lineas = [
      { id: 1, nombre: 'Media docena', es_regalo: false, es_cortesia: false, linea_combo_id: null },
      { id: 2, nombre: 'Frappé (regalo)', es_regalo: true, es_cortesia: false, linea_combo_id: null },
      { id: 3, nombre: 'Cortesía', es_regalo: false, es_cortesia: true, linea_combo_id: null },
      { id: 4, nombre: 'Parte de combo', es_regalo: false, es_cortesia: false, linea_combo_id: 9 },
    ];
    expect(lineasParaComprobante(lineas).map((l) => l.id)).toEqual([1]);
  });
});

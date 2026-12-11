import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ConteoDenominacionesDto } from './dto/arqueo.dto';
import { calcularTotalConteo } from './cierre.util';

describe('conteo de billetes y monedas', () => {
  it('rechaza fracciones en la cantidad de piezas', () => {
    const e = validateSync(plainToInstance(ConteoDenominacionesDto, { '20': 2.5 }));
    expect(e.length).toBe(1);
  });
  it('acepta enteros', () => {
    expect(validateSync(plainToInstance(ConteoDenominacionesDto, { '20': 2, '0.5': 3 }))).toHaveLength(0);
  });
  it('si llega una fracción igual se redondea a piezas enteras', () => {
    expect(calcularTotalConteo({ '20': 2.4 })).toBe(40);
  });
});

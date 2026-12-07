import { EscalaBono, escalaDelDia, estadoDelDia, validarNiveles } from './bono-rendimiento.calculo';

const niv = (v: number[], b: number[]) => ['Gold', 'Platinum', 'Diamond'].map((nombre, i) => ({ orden: i + 1, nombre, ventaMinima: v[i], bono: b[i] }));
const lv: EscalaBono = { id: 1, nombre: 'Lunes a viernes', diasSemana: [1, 2, 3, 4, 5], fechas: [], activo: true, niveles: niv([2000, 2500, 3000], [60, 120, 200]) };
const sab: EscalaBono = { id: 2, nombre: 'Sábado', diasSemana: [6], fechas: [], activo: true, niveles: niv([2200, 2600, 3000], [60, 120, 200]) };
const esp: EscalaBono = { id: 3, nombre: 'Fecha especial', diasSemana: [], fechas: ['2026-12-08'], activo: true, niveles: niv([3000, 3500, 4000], [80, 160, 250]) };

describe('escalaDelDia', () => {
  it('usa el día de la semana y una fecha especial manda sobre él', () => {
    expect(escalaDelDia('2026-12-07', [lv, sab, esp])?.id).toBe(1); // lunes
    expect(escalaDelDia('2026-12-12', [lv, sab, esp])?.id).toBe(2); // sábado
    expect(escalaDelDia('2026-12-08', [lv, sab, esp])?.id).toBe(3); // martes con fecha especial
    expect(escalaDelDia('2026-12-13', [lv, sab, esp])).toBeNull(); // domingo sin escala
  });
  it('ignora escalas apagadas', () => {
    expect(escalaDelDia('2026-12-07', [{ ...lv, activo: false }])).toBeNull();
  });
});

describe('estadoDelDia', () => {
  it('sin llegar al primer nivel falta lo del primero', () => {
    const e = estadoDelDia(1800, lv);
    expect(e.nivel).toBeNull();
    expect(e.siguiente?.nombre).toBe('Gold');
    expect(e.falta).toBe(200);
  });
  it('justo en el monto ya cuenta el nivel', () => {
    expect(estadoDelDia(2500, lv).nivel?.nombre).toBe('Platinum');
    expect(estadoDelDia(2500, lv).falta).toBe(500);
  });
  it('el tope es el nivel más alto', () => {
    const e = estadoDelDia(9000, lv);
    expect(e.nivel?.nombre).toBe('Diamond');
    expect(e.siguiente).toBeNull();
    expect(e.falta).toBeNull();
  });
  it('sin escala no hay nivel', () => {
    expect(estadoDelDia(5000, null).nivel).toBeNull();
  });
});

describe('validarNiveles', () => {
  it('acepta niveles crecientes y rechaza desorden o más de 3', () => {
    expect(validarNiveles(lv.niveles)).toBeNull();
    expect(validarNiveles([{ nombre: 'A', ventaMinima: 3000, bono: 1 }, { nombre: 'B', ventaMinima: 2000, bono: 1 }])).toMatch(/más venta/);
    expect(validarNiveles([...lv.niveles, lv.niveles[0]])).toMatch(/1 a 3/);
  });
});

import { calcularAfp, ConfigAfp, TasaAfp } from './afp.calculo';

const habitat: TasaAfp = { codigo: 'HABITAT', nombre: 'AFP Habitat', aporte: 0.1, comisionFlujo: 0.0147, comisionMixta: 0, prima: 0.0137 };
const onp: TasaAfp = { codigo: 'ONP', nombre: 'ONP', aporte: 0.13, comisionFlujo: 0, comisionMixta: 0, prima: 0 };
const cfg: ConfigAfp = { comisionTipo: 'MIXTA', asignacionFamiliar: 0, afProrratear: true, pctAporte: null, pctPrima: null, pctComision: null, sisPct: 0 };

describe('calcularAfp', () => {
  it('caso de la plantilla (Diana, Habitat, comisión mixta 0): 1,411.67 → 141.17 + 19.34 = 160.51', () => {
    const r = calcularAfp(1411.67, 1, habitat, cfg);
    expect(r).toMatchObject({ asegurable: 1411.67, aporte: 141.17, prima: 19.34, comision: 0, total: 160.51 });
  });
  it('comisión sobre flujo usa la tasa variable', () => {
    expect(calcularAfp(1000, 1, habitat, { ...cfg, comisionTipo: 'FLUJO' }).comision).toBe(14.7);
  });
  it('ONP descuenta solo 13 %', () => {
    expect(calcularAfp(1000, 1, onp, cfg).total).toBe(130);
  });
  it('asignación familiar prorrateada o completa y SIS informativo', () => {
    const base = { ...cfg, asignacionFamiliar: 100, sisPct: 0.0174 };
    expect(calcularAfp(500, 0.5, onp, base).asignacionFamiliar).toBe(50);
    expect(calcularAfp(500, 0.5, onp, { ...base, afProrratear: false }).asignacionFamiliar).toBe(100);
    expect(calcularAfp(1000, 1, onp, base)).toMatchObject({ asegurable: 1100, sisEmpleador: 19.14 });
  });
  it('los porcentajes propios reemplazan a la tabla y sin ganado no hay descuento', () => {
    expect(calcularAfp(1000, 1, habitat, { ...cfg, pctAporte: 0.05, pctPrima: 0, pctComision: 0 }).total).toBe(50);
    expect(calcularAfp(0, 1, habitat, { ...cfg, asignacionFamiliar: 100 }).total).toBe(0);
  });
});

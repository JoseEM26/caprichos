import { describe, it, expect } from 'vitest';
import { maquetarArea, FUENTES_TSPL, lineasTicketPago } from '../index.js';
import type { Primitiva, EtiquetaAreaDatos, TicketPagoDatos } from '../index.js';

const largo = 'ADMINISTRACION INTERNACIONAL DE EMPRESAS';
const area: EtiquetaAreaDatos = {
  areaNombre: 'COCINA', areaIndex: 1, totalAreas: 2, codigo: 'CP-W999', modalidadPill: 'MESA 3', who: 'Jose', canal: 'Mozo', hora: '21:59',
  fecha: '25/10/2026', esCompacta: false, nota: largo, printer: 'Etiquetera de cocina',
  lineas: Array.from({ length: 6 }, (_, i) => ({ cantidad: 2, nombre: `Sandwich ${i} ${largo}`, tamano: 'Grande', opciones: ['Sin cebolla', 'Salsa aparte'] })),
};
const casos: [string, () => ReturnType<typeof maquetarArea>][] = [['area', () => maquetarArea(area)]];

describe('maqueta de etiquetas', () => {
  it.each(casos)('%s: lienzo vertical 508x813, logo y determinista', (_n, f) => {
    const m = f();
    expect([m.W, m.H]).toEqual([508, 813]);
    expect(m.primitivas.filter((p) => p.t === 'logo')).toHaveLength(1);
    expect(JSON.stringify(f())).toBe(JSON.stringify(m));
  });

  it.each(casos)('%s: todo texto queda dentro del lienzo y de su marco', (_n, f) => {
    const m = f();
    for (const p of m.primitivas as Primitiva[]) {
      if (p.t !== 'texto') continue;
      const f_ = FUENTES_TSPL[p.fuente];
      expect(p.x).toBeGreaterThanOrEqual(26);
      expect(p.x + p.texto.length * f_.ancho * p.xm).toBeLessThanOrEqual(m.W - 26);
      expect(p.y + f_.alto * p.ym).toBeLessThanOrEqual(m.H - 26);
    }
  });
});

describe('sticker de área: partes de combo', () => {
  it('la línea de un combo imprime «COMBO: NOMBRE»; la suelta, no', () => {
    const d: EtiquetaAreaDatos = { ...area, nota: null, lineas: [
      { cantidad: 1, nombre: 'Hamburguesa', tamano: null, opciones: [], combo: 'Caprikids' },
      { cantidad: 1, nombre: 'Café', tamano: null, opciones: [] },
    ] };
    const textos = (maquetarArea(d).primitivas as Primitiva[]).filter((p) => p.t === 'texto').map((p) => (p as { texto: string }).texto);
    expect(textos).toContain('COMBO: CAPRIKIDS');
    expect(textos.filter((t) => t.startsWith('COMBO:'))).toHaveLength(1);
  });
});

describe('sticker de área: línea de regalo', () => {
  it('la línea regalada imprime «REGALO» bajo el nombre; la normal, no', () => {
    const d: EtiquetaAreaDatos = { ...area, nota: null, lineas: [
      { cantidad: 1, nombre: 'Café', tamano: 'Pequeño', opciones: [], regalo: true },
      { cantidad: 1, nombre: 'Dona', tamano: null, opciones: [] },
    ] };
    const textos = (maquetarArea(d).primitivas as Primitiva[]).filter((p) => p.t === 'texto').map((p) => (p as { texto: string }).texto);
    expect(textos.filter((t) => t === 'REGALO')).toHaveLength(1);
    expect(textos.indexOf('REGALO')).toBeGreaterThan(textos.indexOf('1 x Café'));
  });
});

describe('lineasTicketPago', () => {
  const t: TicketPagoDatos = {
    local: { nombre: 'Caprichos', ruc: '2012345' }, codigo: 'CP-1', fecha: '30/10/2026', hora: '10:15', who: 'Jose', modalidad: 'MESA',
    lineas: [{ cantidad: 2, nombre: 'Frappe Oreo con un nombre larguisimo para cortar', tamano: '16oz', subtotal: 36 }],
    total: 36, pagos: [{ medio: 'EFECTIVO', monto: 36, recibido: 40, vuelto: 4 }], comprobante: { tipo: 'BOLETA', numero: 'B001-1' },
  };
  it.each([48, 32])('ninguna linea pasa de %i columnas', (c) => {
    const ls = lineasTicketPago(t, c);
    expect(ls.every((l) => l.texto.length <= c)).toBe(true);
    expect(ls.find((l) => l.texto.startsWith('TOTAL'))?.texto).toMatch(/S\/ 36\.00$/);
    expect(ls[0]).toMatchObject({ texto: 'Caprichos', centrado: true, negrita: true });
  });

  it('propina: línea propia debajo del TOTAL (la venta); sin propina no aparece', () => {
    const conPropina = lineasTicketPago({ ...t, propina: 5 }, 48).map((l) => l.texto);
    const total = conPropina.findIndex((x) => x.startsWith('TOTAL'));
    expect(conPropina[total]).toMatch(/S\/ 36\.00$/);
    expect(conPropina[total + 1]).toMatch(/^Propina \(aparte\)\s+S\/ 5\.00$/);
    expect(lineasTicketPago(t, 48).some((l) => l.texto.includes('Propina'))).toBe(false);
  });

  it('ajuste por cambio de dirección: saldo o devolución pendiente; sin ajuste no aparece', () => {
    const saldo = lineasTicketPago({ ...t, ajusteUbicacion: { tipo: 'SALDO', monto: 6 } }, 48).map((l) => l.texto);
    expect(saldo).toContain('Ajuste por cambio de dirección: +S/ 6.00');
    const devo = lineasTicketPago({ ...t, ajusteUbicacion: { tipo: 'DEVOLUCION', monto: 2.5 } }, 48).map((l) => l.texto);
    expect(devo).toContain('Devolución pendiente S/ 2.50');
    const sin = lineasTicketPago({ ...t, ajusteUbicacion: null }, 48).map((l) => l.texto);
    expect(sin.some((x) => x.includes('Ajuste') || x.includes('Devolución pendiente'))).toBe(false);
  });
});

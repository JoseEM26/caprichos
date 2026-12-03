import { describe, expect, it } from 'vitest';
import { lineasTicketPago } from '../etiquetas/ticketPago.js';
import { generarTicketEscPos } from '../impresora/generadorTicket.js';

const base: any = { local: { nombre: 'Caprichos' }, codigo: 'CP-1', fecha: '02/12/2026', hora: '20:00', who: 'Ana', modalidad: 'MESA', lineas: [], total: 10, pagos: [] };

describe('voucher: puntos y logo', () => {
  it('sin fidelidad el ticket no cambia; con ella muestra puntos, cuenta y mensaje', () => {
    expect(lineasTicketPago(base, 32).some((l) => l.texto.includes('PUNTOS'))).toBe(false);
    const t = lineasTicketPago({ ...base, fidelidad: { telefono: '******321', puntos: 7.5, registrado: false, mensaje: 'Crea tu contraseña en caprichos.pe' } }, 32).map((l) => l.texto).join('\n');
    expect(t).toContain('TUS PUNTOS CAPRICHOS');
    expect(t).toContain('7.50');
    expect(t).toContain('Sin registrar');
    expect(t).toContain('Crea tu contraseña');
  });
  it('el voucher ESC/POS lleva el logo (GS v 0) arriba', () => {
    const b = generarTicketEscPos(base, 32);
    const i = b.findIndex((x, k) => x === 0x1d && b[k + 1] === 0x76 && b[k + 2] === 0x30);
    expect(i).toBeGreaterThan(0);
    expect(b[i + 4]).toBe(24); // bytes por fila
    expect(b[i + 6]).toBe(192); // alto
  });
});

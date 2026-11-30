import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
let permisos: string[] = [];
let rol = 'CAJERO';
vi.mock('../../../comun/sesion', () => ({ useSesion: () => ({ tiene: (p: string) => permisos.includes(p), usuario: { rol } }) }));
vi.mock('../SeccionVouchersPedido', () => ({ SeccionVouchersPedido: () => <div data-testid="vouchers" /> }));
vi.mock('../../salon/componentes/clienteCuenta', () => ({ buscarCuentaPorTelefono: vi.fn() }));
vi.mock('../../mensajes/mensajesApi', () => ({ listarConversaciones: vi.fn() }));

import { DetalleVentaModal } from '../DetalleVentaModal';
import { itemsCaja, notaSinRegalo } from '../detalleCaja';
import { listarConversaciones } from '../../mensajes/mensajesApi';
import { buscarCuentaPorTelefono } from '../../salon/componentes/clienteCuenta';
import { pedidosApi } from '../pedidosApi';
import { lineaTiempoApi } from '../lineaTiempoApi';

// Pedido de ejemplo: una torta de S/ 14 y un café regalado (promo REGALO, precio 0)
const lineas: any[] = [
  { id: 'l1', nombre: 'Torta', cantidad: 1, precio_unit: 14, subtotal: 14, nota: null, linea_combo_id: null, es_regalo: false },
  { id: 'l2', nombre: 'Café', tamano: 'Pequeño', cantidad: 1, precio_unit: 0, subtotal: 0, nota: 'Regalo: Media docena · sin azúcar', nombres_persona: ['Luis'], linea_combo_id: null, es_regalo: true },
];
const base: any = {
  id: '7', codigo: 'P-0007', canal: 'SALON', modalidad: 'MESA', estado: 'ENTREGADO', mesa_nombre: 'Mesa 4',
  cliente_nombre: 'Ana Prueba', pago_estado: 'PAGADO', pago_metodo: 'EFECTIVO',
  subtotal: 14, descuento: 0, total: 14, creado_en: '2026-11-10T15:00:00Z', lineas, paga_con: 20,
};
const lt: any = {
  pedidoId: '7', atendidoPor: null, canal: 'SALON', modalidad: 'MESA', mesa: 'Mesa 4', totalSeg: 0, completo: true,
  etapas: [{ codigo: 'LISTO', etiqueta: 'Listo', area: null, desde: null, hasta: null, duracionSeg: null, estimada: false }],
};

describe('Regalo en Caja: detalle de venta', () => {
  it('la línea regalada se ve «Regalo» con «S/ 0.00 · Gratis» y el total no la suma (14 + 0 = 14)', async () => {
    permisos = []; rol = 'CAJERO';
    vi.mocked(listarConversaciones).mockResolvedValue({ chats: [] } as any);
    vi.mocked(buscarCuentaPorTelefono).mockResolvedValue(null);
    vi.spyOn(pedidosApi, 'obtenerPorId').mockResolvedValue(base);
    vi.spyOn(lineaTiempoApi, 'obtener').mockResolvedValue(lt);
    render(<DetalleVentaModal pedidoId="7" alCerrar={vi.fn()} />);
    const fila = (await screen.findByText('Café', { exact: false })).closest('tr') as HTMLElement;
    expect(within(fila).getByText('🎁 Regalo')).toBeInTheDocument();
    expect(within(fila).getByText('S/ 0.00 · Gratis')).toBeInTheDocument();
    expect(within(fila).queryByText(/Regalo: Media docena/)).toBeNull();
    expect(within(fila).getByText('Nota: sin azúcar')).toBeInTheDocument();
    const suma = lineas.reduce((a, l) => a + Number(l.subtotal), 0);
    expect(suma).toBe(14);
    expect(screen.getAllByText('S/ 14.00').length).toBeGreaterThan(0);
  });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });
});

describe('Regalo en Caja: items y notas', () => {
  it('itemsCaja marca el regalo y quita «Regalo: …» de la nota; la línea normal queda igual', () => {
    const [torta, cafe] = itemsCaja(lineas);
    expect(torta.regalo).toBe(false);
    expect(cafe.regalo).toBe(true);
    expect(cafe.nota).toBe('sin azúcar');
    expect(cafe.detalle).toBe('Pequeño · Para Luis');
  });

  it('notaSinRegalo', () => {
    expect(notaSinRegalo('Regalo: Media docena')).toBeNull();
    expect(notaSinRegalo('Regalo: X · sin hielo')).toBe('sin hielo');
    expect(notaSinRegalo(null)).toBeNull();
  });
});

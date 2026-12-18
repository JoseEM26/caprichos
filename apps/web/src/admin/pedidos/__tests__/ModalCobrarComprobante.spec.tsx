import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ModalCobrar } from '../ModalCobrar';
import { Pedido } from '../pedidosApi';
import { vouchersApi } from '../../vouchers/vouchersApi';
import * as reducirModulo from '../../vouchers/reducirImagenVoucher';

// Caja: la foto del comprobante del pago digital (Yape, Plin, transferencia) es OPCIONAL: nunca frena el cobro.
// La IA solo informa; sin foto el cobro viaja con confirmaSinCaptura y queda auditado «sin captura».

const pedido: Pedido = {
  id: '77',
  codigo: 'CP-077',
  canal: 'CARTA',
  modalidad: 'DELIVERY',
  estado: 'COLA',
  pago_estado: 'PENDIENTE',
  total: '35.00',
  subtotal: '35.00',
  descuento: '0',
  creado_en: '2026-10-27T18:00:00Z',
};

// El servidor marca legible=false cuando el semáforo es ILEGIBLE (un ILEGIBLE no cuenta como comprobante)
const lecturaIlegible = {
  id: '9',
  legible: false,
  semaforo: 'ILEGIBLE' as const,
  motivos: ['El monto no se distingue'],
  extraido: {
    legible: true,
    monto: null,
    operacion: null,
    fecha: null,
    hora: null,
    titular: null,
    destinoNumero: null,
    medioDetectado: 'YAPE' as const,
    confianza: 0.4,
  },
};

describe('ModalCobrar: comprobante del pago digital', () => {
  let cobrar: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.restoreAllMocks();
    cobrar = vi.fn().mockResolvedValue({});
    vi.spyOn(reducirModulo, 'reducirImagenVoucher').mockImplementation(async (archivo) => archivo);
  });

  const abrirYape = () => {
    render(<ModalCobrar pedido={pedido} alCerrar={vi.fn()} alCobrarExitoso={vi.fn()} cobrar={cobrar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Yape' }));
  };

  // Un solo paso: Registrar cobro cobra (ya no hay una segunda ventana «Cobrar»)
  const confirmarCobro = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Registrar cobro' }));
  };

  it('efectivo no pide foto y se puede cobrar', () => {
    render(<ModalCobrar pedido={pedido} alCerrar={vi.fn()} alCobrarExitoso={vi.fn()} cobrar={cobrar} />);
    expect(screen.queryByTestId('seccion-comprobante-cobro')).toBeNull();
    expect(screen.getByRole('button', { name: 'Registrar cobro' })).not.toBeDisabled();
  });

  it('Yape sin foto: ofrece la foto (opcional) y deja registrar el cobro; viaja confirmaSinCaptura', async () => {
    abrirYape();

    expect(screen.getByTestId('seccion-comprobante-cobro').textContent).toMatch(/Comprobante del pago digital \(YAPE, opcional\)/);
    expect(screen.getByRole('button', { name: 'Registrar cobro' })).not.toBeDisabled();
    expect(screen.queryByTestId('motivo-sin-voucher')).toBeNull();

    await confirmarCobro();
    await waitFor(() => {
      expect(cobrar).toHaveBeenCalledWith({
        pedidoId: '77',
        pagos: [{ medio: 'YAPE', monto: 35 }],
        confirmaSinCaptura: true,
      });
    });
  });

  it('con foto legible: la guarda, muestra la lectura y cobra con voucherId', async () => {
    const legible = { ...lecturaIlegible, legible: true, semaforo: 'CONFIABLE' as const, motivos: [] };
    const subir = vi.spyOn(vouchersApi, 'subirVoucher').mockResolvedValue(legible as any);
    abrirYape();

    const input = screen.getByTestId('input-voucher-archivo');
    fireEvent.change(input, { target: { files: [new File(['foto'], 'yape.jpg', { type: 'image/jpeg' })] } });

    await waitFor(() => {
      expect(screen.getByTestId('voucher-guardado')).toBeDefined();
    });
    expect(subir).toHaveBeenCalledWith(expect.anything(), '77', 'YAPE');
    expect(screen.getByTestId('tarjeta-lectura-voucher')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Registrar cobro' })).not.toBeDisabled();

    await confirmarCobro();
    await waitFor(() => {
      expect(cobrar).toHaveBeenCalledWith(expect.objectContaining({ pedidoId: '77', voucherId: '9' }));
    });
    expect(cobrar.mock.calls[0][0]).not.toHaveProperty('sinVoucher');
  });

  it('la foto que ya subió el mozo: Caja la ve y cobra con ese voucher, sin subir otra', async () => {
    const yaSubido = {
      id: '55',
      pedidoId: '77',
      archivoId: '901',
      origen: 'MOZO',
      medio: 'YAPE',
      semaforo: 'CONFIABLE',
      motivos: [],
      extraido: lecturaIlegible.extraido,
      creadoEn: '2026-10-28T12:00:00.000Z',
    };
    const listar = vi.spyOn(vouchersApi, 'listarVouchers').mockResolvedValue([yaSubido] as any);
    const subir = vi.spyOn(vouchersApi, 'subirVoucher');
    render(<ModalCobrar pedido={pedido} alCerrar={vi.fn()} alCobrarExitoso={vi.fn()} cobrar={cobrar} />);

    await waitFor(() => {
      expect(listar).toHaveBeenCalledWith({ pedidoId: '77', estado: 'todos' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Yape' }));

    expect(screen.getByTestId('voucher-guardado')).toBeDefined();
    expect(screen.getByTestId('tarjeta-lectura-voucher')).toBeDefined();
    expect(screen.queryByTestId('seccion-subir-voucher-mozo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Registrar cobro' })).not.toBeDisabled();

    await confirmarCobro();
    await waitFor(() => {
      expect(cobrar).toHaveBeenCalledWith(expect.objectContaining({ pedidoId: '77', voucherId: '55' }));
    });
    expect(subir).not.toHaveBeenCalled();
  });

  it('solo hay una foto ilegible del mozo: no se usa como comprobante, pero Caja puede cobrar sin captura', async () => {
    vi.spyOn(vouchersApi, 'listarVouchers').mockResolvedValue([
      {
        id: '56',
        archivoId: '902',
        medio: 'YAPE',
        semaforo: 'ILEGIBLE',
        motivos: [],
        extraido: lecturaIlegible.extraido,
        creadoEn: '2026-10-28T12:00:00.000Z',
      },
    ] as any);
    render(<ModalCobrar pedido={pedido} alCerrar={vi.fn()} alCobrarExitoso={vi.fn()} cobrar={cobrar} />);
    await waitFor(() => expect(vouchersApi.listarVouchers).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Yape' }));

    expect(screen.queryByTestId('voucher-guardado')).toBeNull();
    expect(screen.getByRole('button', { name: 'Registrar cobro' })).not.toBeDisabled();
    await confirmarCobro();
    await waitFor(() => expect(cobrar).toHaveBeenCalledWith(expect.objectContaining({ confirmaSinCaptura: true })));
    expect(cobrar.mock.calls[0][0]).not.toHaveProperty('voucherId');
  });

  it('con foto ILEGIBLE: no cuenta como comprobante, sugiere otra foto o seguir sin captura, y cobra sin voucherId', async () => {
    vi.spyOn(vouchersApi, 'subirVoucher').mockResolvedValue(lecturaIlegible as any);
    abrirYape();

    fireEvent.change(screen.getByTestId('input-voucher-archivo'), {
      target: { files: [new File(['foto'], 'yape.jpg', { type: 'image/jpeg' })] },
    });

    expect(await screen.findByText('No se lee: puedes subir otra foto o seguir sin captura (es opcional).')).toBeDefined();
    expect(screen.queryByTestId('voucher-guardado')).toBeNull();
    expect(screen.getByRole('button', { name: 'Registrar cobro' })).not.toBeDisabled();

    await confirmarCobro();
    await waitFor(() => {
      expect(cobrar).toHaveBeenCalledWith({
        pedidoId: '77',
        pagos: [{ medio: 'YAPE', monto: 35 }],
        confirmaSinCaptura: true,
      });
    });
  });
});

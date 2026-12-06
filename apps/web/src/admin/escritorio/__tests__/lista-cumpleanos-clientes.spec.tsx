import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ListaCumpleanosClientes } from '../ListaCumpleanosClientes';
import * as sesionModulo from '../../../comun/sesion';
import { api, ErrorApi } from '../../../comun/api';

const cliente = (extra: Record<string, unknown> = {}) => ({
  nombre: 'Rosa Lima',
  fecha: 'sáb 5 dic',
  enDias: 0,
  etiqueta: 'Hoy',
  partyId: '20',
  conversacionId: '77',
  celular: '9•• ••• 321',
  ventanaAbierta: true,
  chatCelular: '987654321',
  puedeSaludar: true,
  cortesiaEsteAnio: false,
  ...extra,
});
const respuesta = (proximos: unknown[]) => ({ ventanaDias: 31, proximos });

function sesion(permisos: string[], usuario: any = { rol: 'CAJERO', roles: ['CAJERO'] }) {
  vi.spyOn(sesionModulo, 'useSesion').mockReturnValue({ tiene: (p: string) => permisos.includes(p), usuario } as any);
}

const TEXTOS = { anticipado: 'Se acerca ({cuando}) {nombre}', anticipadoCortesia: 'Se acerca ({cuando}) {nombre}, cortesía' };

describe('ListaCumpleanosClientes: saludo a quien cumple hoy', () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => vi.restoreAllMocks());

  it('sin cortesias/dar no muestra el botón de saludo', async () => {
    sesion(['clientes/ver']);
    vi.spyOn(api, 'get').mockResolvedValue(respuesta([cliente()]));
    render(<ListaCumpleanosClientes />);
    expect(await screen.findByText('Rosa Lima', { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar saludo' })).not.toBeInTheDocument();
  });

  it('envía por WhatsApp (SISTEMA) con la casilla de cortesía marcada por defecto', async () => {
    sesion(['cortesias/dar']);
    vi.spyOn(api, 'get').mockResolvedValue(respuesta([cliente()]));
    const post = vi.spyOn(api, 'post').mockResolvedValue({ canal: 'SISTEMA', enviado: true });
    render(<ListaCumpleanosClientes />);
    const casilla = await screen.findByRole('checkbox', { name: 'Incluir cortesía' });
    expect(casilla).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar saludo' }));
    expect(await screen.findByText('Saludo enviado')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('/admin/escritorio/cumpleanos-clientes/20/saludo', { conCortesia: true });
  });

  it('sin ventana abierta abre wa.me en una pestaña nueva y no pone nada en el chat', async () => {
    sesion(['cortesias/dar']);
    vi.spyOn(api, 'get').mockResolvedValue(respuesta([cliente({ ventanaAbierta: false, conversacionId: null })]));
    vi.spyOn(api, 'post').mockResolvedValue({ canal: 'WA_ME', url: 'https://wa.me/51987654321?text=hola' });
    const abrir = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<ListaCumpleanosClientes />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Incluir cortesía' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar saludo' }));
    await waitFor(() => expect(abrir).toHaveBeenCalledWith('https://wa.me/51987654321?text=hola', '_blank', 'noopener'));
  });

  it('manda conCortesia false si quitan la casilla', async () => {
    sesion(['cortesias/dar']);
    vi.spyOn(api, 'get').mockResolvedValue(respuesta([cliente()]));
    const post = vi.spyOn(api, 'post').mockResolvedValue({ canal: 'SISTEMA', enviado: true });
    render(<ListaCumpleanosClientes />);
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Incluir cortesía' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar saludo' }));
    await screen.findByText('Saludo enviado');
    expect(post).toHaveBeenCalledWith(expect.any(String), { conCortesia: false });
  });

  it('sin contacto muestra el mensaje del servidor', async () => {
    sesion(['cortesias/dar']);
    vi.spyOn(api, 'get').mockResolvedValue(respuesta([cliente({ puedeSaludar: true })]));
    vi.spyOn(api, 'post').mockRejectedValue(new ErrorApi('SIN_CONTACTO', 'No hay un chat abierto con este cliente ni un celular registrado.'));
    render(<ListaCumpleanosClientes />);
    fireEvent.click(await screen.findByRole('button', { name: 'Enviar saludo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay un chat abierto con este cliente');
  });

  it('si no hay chat ni celular no ofrece el botón, y dice por qué', async () => {
    sesion(['cortesias/dar']);
    vi.spyOn(api, 'get').mockResolvedValue(respuesta([cliente({ puedeSaludar: false, celular: null, chatCelular: null, ventanaAbierta: false })]));
    render(<ListaCumpleanosClientes />);
    expect(await screen.findByText(/no se puede saludar por ahora/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar saludo' })).not.toBeInTheDocument();
  });

  it('avisa si ya recibió su cortesía de cumpleaños este año', async () => {
    sesion(['cortesias/dar']);
    vi.spyOn(api, 'get').mockResolvedValue(respuesta([cliente({ cortesiaEsteAnio: true })]));
    render(<ListaCumpleanosClientes />);
    expect(await screen.findByText('Ya recibió su cortesía de cumpleaños este año.')).toBeInTheDocument();
  });

  it('el editor del mensaje solo lo ve el ADMIN y guarda los cuatro textos', async () => {
    sesion(['cortesias/dar'], { rol: 'ADMIN', roles: ['ADMIN'] });
    const get = vi.spyOn(api, 'get').mockImplementation(async (ruta: string) =>
      ruta.endsWith('/mensaje') ? { ...TEXTOS, saludo: 'Hola {nombre}', saludoCortesia: 'Hola {nombre}, cortesía' } : respuesta([]),
    );
    const put = vi.spyOn(api, 'put').mockResolvedValue({ ...TEXTOS, saludo: 'Hola {nombre}!', saludoCortesia: 'Hola {nombre}, cortesía' });
    render(<ListaCumpleanosClientes />);
    expect(await screen.findByText('Editar mensaje del saludo')).toBeInTheDocument();
    await waitFor(() => expect(get).toHaveBeenCalledWith('/admin/escritorio/cumpleanos-clientes/mensaje'));
    const textos = await screen.findAllByRole('textbox');
    expect(textos).toHaveLength(4);
    fireEvent.change(textos[0], { target: { value: 'Hola {nombre}!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/admin/escritorio/cumpleanos-clientes/mensaje', { ...TEXTOS, saludo: 'Hola {nombre}!', saludoCortesia: 'Hola {nombre}, cortesía' }));
  });

  it('a quien no es ADMIN no le aparece el editor', async () => {
    sesion(['cortesias/dar']);
    vi.spyOn(api, 'get').mockResolvedValue(respuesta([]));
    render(<ListaCumpleanosClientes />);
    await screen.findByText('Sin cumpleaños en los próximos 30 días');
    expect(screen.queryByText('Editar mensaje del saludo')).not.toBeInTheDocument();
  });
});

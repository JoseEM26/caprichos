import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ComandaTarjeta } from '../ComandaTarjeta';
import { CocinaAdminView } from '../CocinaAdminView';
import type { Comanda } from '../cocinaTipos';
import * as cocinaApi from '../cocinaApi';
import * as sesionModulo from '../../../comun/sesion';
import * as socketModulo from '../../../comun/socket';

vi.mock('../audioAlerta', () => ({
  reproducirCampanaCocina: vi.fn(),
  estaSilenciado: vi.fn().mockReturnValue(false),
  setSilenciado: vi.fn(),
}));

const base: Comanda = {
  id: '7-1',
  pedidoId: '7',
  areaId: '1',
  areaNombre: 'Bebidas',
  ticket: 'CP-0007',
  codigo: 'CP-0007',
  canal: 'WEB',
  modalidad: 'LLEVAR',
  mesa: null,
  minutos: 3,
  color: 'VERDE',
  creado_en: new Date(Date.now() - 3 * 60000).toISOString(),
  lineas: [
    {
      id: '1',
      nombre: 'Latte',
      cantidad: 1,
      opciones: [
        { id: '201', nombre: 'Entera', grupo: 'Leche', pocoPedida: false },
        { id: '203', nombre: 'Almendra', grupo: 'Leche', pocoPedida: true },
      ],
    },
  ],
};

describe('Ficha de cocina: opción menos pedida', () => {
  it('resalta la opción marcada y deja las demás normales, con texto accesible «poco pedida»', () => {
    render(<ComandaTarjeta comanda={base} soloLectura />);
    const destacada = screen.getByTestId('opcion-poco-pedida');
    expect(destacada).toHaveTextContent('Almendra');
    expect(destacada).toHaveTextContent('(poco pedida)');
    expect(destacada.style.fontWeight).toBe('800');
    // La opción normal no lleva la marca
    expect(screen.getByText('Entera').closest('[data-testid="opcion-poco-pedida"]')).toBeNull();
    expect(screen.getAllByTestId('opcion-poco-pedida')).toHaveLength(1);
  });
});

describe('Ficha de cocina: nombre del cliente y código', () => {
  it('con nombre, el nombre va en la cabecera y el código ocupa el centro sin correlativo', () => {
    render(<ComandaTarjeta comanda={{ ...base, cliente: 'Ana Quispe' }} soloLectura />);
    const nombre = screen.getByTestId('comanda-cliente');
    expect(nombre).toHaveTextContent('Ana Quispe');
    expect(nombre).toHaveClass('cpd-nombre');
    const codigo = screen.getByTestId('comanda-codigo');
    expect(codigo).toHaveTextContent('CP-0007');
    // el código va chico en la esquina
    expect(codigo).toHaveClass('cpd-cod');
    // sin correlativo del día, el centro muestra «—»
    expect(screen.getByTestId('sin-correlativo')).toHaveTextContent('—');
    expect(screen.queryByTestId('correlativo')).toBeNull();
  });

  it('sin nombre, la cabecera dice «Sin nombre» y el código sigue chico', () => {
    render(<ComandaTarjeta comanda={base} soloLectura />);
    expect(screen.getByTestId('comanda-cliente')).toHaveTextContent('Sin nombre');
    const codigo = screen.getByTestId('comanda-codigo');
    expect(codigo).toHaveTextContent('CP-0007');
    expect(codigo).toHaveClass('cpd-cod');
    expect(screen.getByTestId('sin-correlativo')).toHaveTextContent('—');
  });
});

describe('Pantalla de cocina: despejar según Confirmar al despejar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(socketModulo, 'useEventos').mockImplementation(() => {});
    vi.spyOn(sesionModulo, 'useSesion').mockReturnValue({
      usuario: { partyId: '1', nombres: 'Cocinero', rol: 'COCINA' },
      permisos: ['cocina/ver', 'cocina/despejar'],
      debeCambiar: false,
      cargando: false,
      autenticado: true,
      ingresar: vi.fn(),
      salir: vi.fn(),
      renovar: vi.fn(),
      refrescarYo: vi.fn(),
      marcarClaveCambiada: vi.fn(),
      tiene: vi.fn().mockReturnValue(true),
    });
    vi.spyOn(cocinaApi, 'listarAreasCocina').mockResolvedValue([{ id: '1', nombre: 'Bebidas', comandasPendientes: 1 }]);
    vi.spyOn(cocinaApi, 'listarComandasArea').mockResolvedValue([base]);
    vi.spyOn(cocinaApi, 'obtenerAltaDemanda').mockResolvedValue({ activa: false, minutos: 0, pausa: false });
  });

  const renderVista = () =>
    render(
      <BrowserRouter>
        <CocinaAdminView />
      </BrowserRouter>,
    );

  it('con la confirmación encendida, Despejar pide Sí o No antes de despejar', async () => {
    vi.spyOn(cocinaApi, 'obtenerAjustesCocina').mockResolvedValue({ confirmarDespejar: true });
    const despejar = vi.spyOn(cocinaApi, 'despejarComanda').mockResolvedValue({ ok: true });
    renderVista();

    fireEvent.click(await screen.findByRole('button', { name: 'Listo todo' }));
    expect(await screen.findByText(/¿Marcar como listo\?/)).toBeInTheDocument();
    expect(despejar).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Sí, marcar listo' }));
    await waitFor(() => expect(despejar).toHaveBeenCalledWith('7', '1'));
  });

  it('con la confirmación apagada, un toque despeja directo sin Sí o No', async () => {
    vi.spyOn(cocinaApi, 'obtenerAjustesCocina').mockResolvedValue({ confirmarDespejar: false });
    const despejar = vi.spyOn(cocinaApi, 'despejarComanda').mockResolvedValue({ ok: true });
    renderVista();

    fireEvent.click(await screen.findByRole('button', { name: 'Listo todo' }));
    await waitFor(() => expect(despejar).toHaveBeenCalledWith('7', '1'));
    expect(screen.queryByText(/¿Marcar como listo/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sí, marcar listo' })).toBeNull();
  });

  it('si no se pueden leer los ajustes, queda la confirmación encendida', async () => {
    vi.spyOn(cocinaApi, 'obtenerAjustesCocina').mockRejectedValue(new Error('red caída'));
    const despejar = vi.spyOn(cocinaApi, 'despejarComanda').mockResolvedValue({ ok: true });
    renderVista();

    fireEvent.click(await screen.findByRole('button', { name: 'Listo todo' }));
    expect(await screen.findByText(/¿Marcar como listo\?/)).toBeInTheDocument();
    expect(despejar).not.toHaveBeenCalled();
  });
});

describe('Resaltado manual «Resaltar siempre»', () => {
  it('ComandaTarjeta pinta la opción manual con texto «SIEMPRE», navy sobre ámbar', () => {
    const c: Comanda = {
      ...base,
      lineas: [{ id: '1', nombre: 'Frappé', cantidad: 1, opciones: [
        { id: '1', nombre: 'Entera', pocoPedida: false },
        { id: '2', nombre: 'Sin lactosa', pocoPedida: true, motivoResaltado: 'MANUAL' },
      ] }],
    };
    render(<ComandaTarjeta comanda={c} soloLectura />);
    const el = screen.getByTestId('opcion-resaltada-manual');
    expect(el.textContent).toContain('Sin lactosa');
    expect(el.textContent).toContain('SIEMPRE');
    expect(el).toHaveStyle({ backgroundColor: '#FFE08A', color: '#0B2C3E' });
    expect(screen.queryByTestId('opcion-poco-pedida')).toBeNull();
  });
});
